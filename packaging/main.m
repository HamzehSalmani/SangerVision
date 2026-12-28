#import <Cocoa/Cocoa.h>
#include <libproc.h>
#include <signal.h>
#include <sys/proc.h>
#include <sys/stat.h>
#include <unistd.h>

static BOOL isSangerVisionRuntime(pid_t pid, struct proc_bsdinfo *process) {
    if (pid <= 0 ||
        proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, process, sizeof(*process)) != sizeof(*process) ||
        process->pbi_uid != getuid()) return NO;

    char executable[PROC_PIDPATHINFO_MAXSIZE];
    if (proc_pidpath(pid, executable, sizeof(executable)) <= 0) return NO;
    NSString *path = [[NSFileManager defaultManager]
        stringWithFileSystemRepresentation:executable length:strlen(executable)];
    NSString *runtime = @"/Contents/Resources/python/bin/python3.12";
    if (![path hasSuffix:runtime]) return NO;
    NSString *bundlePath = [path substringToIndex:path.length - runtime.length];
    NSDictionary *info = [NSBundle bundleWithPath:bundlePath].infoDictionary;
    return [info[@"CFBundleIdentifier"] isEqualToString:@"local.sangervision.trace"];
}

static pid_t listenerOnPort(NSInteger port) {
    NSTask *task = [[NSTask alloc] init];
    task.executableURL = [NSURL fileURLWithPath:@"/usr/sbin/lsof"];
    task.arguments = @[@"-nP", [NSString stringWithFormat:@"-iTCP:%ld", (long)port],
                       @"-sTCP:LISTEN", @"-Fp"];
    NSPipe *pipe = [NSPipe pipe];
    task.standardOutput = pipe;
    task.standardError = NSFileHandle.fileHandleWithNullDevice;
    if (![task launchAndReturnError:nil]) return 0;
    NSData *data = [pipe.fileHandleForReading readDataToEndOfFile];
    [task waitUntilExit];
    if (task.terminationStatus != 0) return 0;

    NSString *output = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    pid_t listener = 0;
    for (NSString *line in [output componentsSeparatedByString:@"\n"]) {
        if (![line hasPrefix:@"p"]) continue;
        if (listener) return 0;
        listener = (pid_t)[[line substringFromIndex:1] intValue];
    }
    return listener;
}

@interface SangerVisionLauncher : NSObject <NSApplicationDelegate>
@property NSMutableArray<NSURL *> *pendingFiles;
@property NSTask *serverTask;
@property NSURL *dataDirectory;
@property NSTimer *pollTimer;
@property NSInteger port;
@property NSInteger pollCount;
@property BOOL checking;
@property BOOL testing;
@property pid_t stoppingPID;
@end

@implementation SangerVisionLauncher

- (instancetype)init {
    self = [super init];
    if (self) {
        _pendingFiles = [NSMutableArray array];
        NSDictionary *env = NSProcessInfo.processInfo.environment;
        _testing = [env[@"VISION_DESKTOP_TEST"] isEqualToString:@"1"];
        _port = _testing ? 8766 : 8742;
        NSURL *support = [NSFileManager.defaultManager URLsForDirectory:NSApplicationSupportDirectory
                                                             inDomains:NSUserDomainMask].firstObject;
        _dataDirectory = [support URLByAppendingPathComponent:@"SangerVision" isDirectory:YES];
        if (_testing && env[@"VISION_DESKTOP_TEST_DATA"])
            _dataDirectory = [NSURL fileURLWithPath:env[@"VISION_DESKTOP_TEST_DATA"] isDirectory:YES];
    }
    return self;
}

- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    [self checkServer];
}

- (void)application:(NSApplication *)application openURLs:(NSArray<NSURL *> *)urls {
    NSSet *extensions = [NSSet setWithArray:@[@"ab1", @"abi", @"scf"]];
    for (NSURL *url in urls) {
        if (url.isFileURL && [extensions containsObject:url.pathExtension.lowercaseString])
            [self.pendingFiles addObject:url];
    }
    [self checkServer];
}

- (void)applicationWillTerminate:(NSNotification *)notification {
    if (self.serverTask.isRunning) [self.serverTask terminate];
}

- (BOOL)applicationShouldHandleReopen:(NSApplication *)application hasVisibleWindows:(BOOL)visible {
    if (!self.pendingFiles.count) [self checkServer];
    return NO;
}

- (void)showError:(NSString *)message {
    NSAlert *alert = [[NSAlert alloc] init];
    alert.messageText = @"SangerVision";
    alert.informativeText = message;
    [NSApp activateIgnoringOtherApps:YES];
    [alert runModal];
}

- (NSURL *)serverURL {
    return [NSURL URLWithString:[NSString stringWithFormat:@"http://127.0.0.1:%ld/", (long)self.port]];
}

- (void)resolvePortConflict {
    pid_t pid = listenerOnPort(self.port);
    struct proc_bsdinfo original;
    if (!isSangerVisionRuntime(pid, &original)) {
        [self showError:[NSString stringWithFormat:
            @"Port %ld is already in use. Close the application using that port and reopen SangerVision.",
            (long)self.port]];
        return;
    }

    NSAlert *alert = [[NSAlert alloc] init];
    alert.messageText = @"An older SangerVision service is still running";
    alert.informativeText = @"Save your work in the older version before continuing. SangerVision will close that service and open this version.";
    [alert addButtonWithTitle:@"Close Older Version and Continue"];
    [alert addButtonWithTitle:@"Cancel"];
    alert.buttons.firstObject.keyEquivalent = @"";
    alert.buttons.lastObject.keyEquivalent = @"\e";
    self.checking = YES;
    [NSApp activateIgnoringOtherApps:YES];
    NSModalResponse choice = [alert runModal];
    self.checking = NO;
    if (choice != NSAlertFirstButtonReturn) return;

    pid_t current = listenerOnPort(self.port);
    if (!current) {
        [self checkServer];
        return;
    }
    struct proc_bsdinfo verified;
    if (current != pid || !isSangerVisionRuntime(pid, &verified) ||
        verified.pbi_start_tvsec != original.pbi_start_tvsec ||
        verified.pbi_start_tvusec != original.pbi_start_tvusec ||
        kill(pid, SIGTERM) != 0) {
        [self showError:@"SangerVision could not close the older service. Reopen this version to try again."];
        return;
    }

    self.stoppingPID = pid;
    self.pollTimer = [NSTimer scheduledTimerWithTimeInterval:0.25 target:self
                                                  selector:@selector(poll:) userInfo:nil repeats:YES];
}

- (void)checkServer {
    if (self.checking || self.stoppingPID) return;
    self.checking = YES;
    NSURL *probe = [NSURL URLWithString:@"desktop-ready" relativeToURL:self.serverURL];
    NSURLRequest *request = [NSURLRequest requestWithURL:probe
                                           cachePolicy:NSURLRequestReloadIgnoringLocalCacheData
                                       timeoutInterval:0.7];
    [[[NSURLSession sharedSession] dataTaskWithRequest:request completionHandler:
      ^(NSData *data, NSURLResponse *response, NSError *error __unused) {
        NSHTTPURLResponse *http = (NSHTTPURLResponse *)response;
        NSString *body = [[NSString alloc] initWithData:data ?: [NSData data] encoding:NSUTF8StringEncoding];
        dispatch_async(dispatch_get_main_queue(), ^{
            self.checking = NO;
            NSString *build = [NSBundle.mainBundle objectForInfoDictionaryKey:@"CFBundleVersion"];
            NSString *serviceBuild = [http valueForHTTPHeaderField:@"X-SangerVision-Build"];
            if (http.statusCode == 200 &&
                [body isEqualToString:@"SangerVision desktop open 2"] &&
                [build isEqualToString:serviceBuild]) {
                self.pollCount = 0;
                [self.pollTimer invalidate];
                self.pollTimer = nil;
                [self openBrowser];
                return;
            }
            if (!self.serverTask.isRunning) {
                if (response) {
                    [self.pollTimer invalidate];
                    self.pollTimer = nil;
                    self.pollCount = 0;
                    [self resolvePortConflict];
                    return;
                }
                if (!response && self.pollCount == 0 && [self startServer]) {
                    self.pollTimer = [NSTimer scheduledTimerWithTimeInterval:0.25 target:self
                        selector:@selector(poll:) userInfo:nil repeats:YES];
                    return;
                }
                if (!self.pollTimer) [self showError:@"The local SangerVision service could not be started."];
            }
        });
    }] resume];
}

- (BOOL)startServer {
    NSURL *resources = NSBundle.mainBundle.resourceURL;
    self.serverTask = [[NSTask alloc] init];
    self.serverTask.executableURL = [resources URLByAppendingPathComponent:@"python/bin/python3.12"];
    self.serverTask.arguments = @[
        @"-I", @"-B", [resources URLByAppendingPathComponent:@"vision/start.py"].path
    ];
    NSMutableDictionary *env = [NSProcessInfo.processInfo.environment mutableCopy];
    env[@"VISION_NATIVE_LAUNCH"] = @"1";
    env[@"VISION_DESKTOP_BUILD"] = [NSBundle.mainBundle objectForInfoDictionaryKey:@"CFBundleVersion"];
    self.serverTask.environment = env;
    NSError *error = nil;
    return [self.serverTask launchAndReturnError:&error];
}

- (void)poll:(NSTimer *)timer {
    if (++self.pollCount > 80) {
        [timer invalidate];
        self.pollTimer = nil;
        self.pollCount = 0;
        NSString *message = self.stoppingPID
            ? @"The older SangerVision service did not exit. Close it and reopen this version."
            : @"The local SangerVision service did not respond.";
        self.stoppingPID = 0;
        [self showError:message];
        return;
    }
    if (self.stoppingPID) {
        struct proc_bsdinfo process;
        if (proc_pidinfo(self.stoppingPID, PROC_PIDTBSDINFO, 0, &process, sizeof(process)) == sizeof(process) &&
            process.pbi_status != SZOMB) return;
        self.stoppingPID = 0;
        self.pollCount = 0;
        [timer invalidate];
        self.pollTimer = nil;
    }
    [self checkServer];
}

- (void)openBrowser {
    NSURLComponents *address = [NSURLComponents componentsWithURL:self.serverURL resolvingAgainstBaseURL:YES];
    if (self.pendingFiles.count) {
        NSURL *directory = [self.dataDirectory URLByAppendingPathComponent:@"finder-open" isDirectory:YES];
        NSFileManager *files = NSFileManager.defaultManager;
        NSError *error = nil;
        if (![files createDirectoryAtURL:directory withIntermediateDirectories:YES
                              attributes:@{NSFilePosixPermissions:@0700} error:&error]) {
            [self showError:@"The selected files could not be passed to SangerVision."];
            return;
        }
        for (NSURL *item in [files contentsOfDirectoryAtURL:directory
                                 includingPropertiesForKeys:@[NSURLContentModificationDateKey]
                                                    options:NSDirectoryEnumerationSkipsHiddenFiles error:nil]) {
            NSDate *modified = nil;
            [item getResourceValue:&modified forKey:NSURLContentModificationDateKey error:nil];
            if (modified && [modified timeIntervalSinceNow] < -600) [files removeItemAtURL:item error:nil];
        }
        NSString *token = [[[NSUUID UUID].UUIDString stringByReplacingOccurrencesOfString:@"-" withString:@""] lowercaseString];
        NSData *manifest = [NSJSONSerialization dataWithJSONObject:[self.pendingFiles valueForKey:@"path"]
                                                           options:0 error:&error];
        NSURL *target = [directory URLByAppendingPathComponent:[token stringByAppendingString:@".json"]];
        if (![manifest writeToURL:target options:NSDataWritingAtomic error:&error]) {
            [self showError:@"The selected files could not be passed to SangerVision."];
            return;
        }
        [self.pendingFiles removeAllObjects];
        address.fragment = [@"finder=" stringByAppendingString:token];
    }
    if (!self.testing) [NSWorkspace.sharedWorkspace openURL:address.URL];
}

@end

int main(void) {
    @autoreleasepool {
        NSApplication *app = NSApplication.sharedApplication;
        SangerVisionLauncher *launcher = [[SangerVisionLauncher alloc] init];
        app.delegate = launcher;
        [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
        [app run];
    }
    return 0;
}
