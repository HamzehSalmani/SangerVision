#import <Cocoa/Cocoa.h>
#include <sys/stat.h>

@interface SangerVisionLauncher : NSObject <NSApplicationDelegate>
@property NSMutableArray<NSURL *> *pendingFiles;
@property NSTask *serverTask;
@property NSURL *dataDirectory;
@property NSTimer *pollTimer;
@property NSInteger port;
@property NSInteger pollCount;
@property BOOL checking;
@property BOOL testing;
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

- (void)checkServer {
    if (self.checking) return;
    self.checking = YES;
    NSURL *probe = [NSURL URLWithString:@"desktop-ready" relativeToURL:self.serverURL];
    NSURLRequest *request = [NSURLRequest requestWithURL:probe
                                           cachePolicy:NSURLRequestReloadIgnoringLocalCacheData
                                       timeoutInterval:0.7];
    [[[NSURLSession sharedSession] dataTaskWithRequest:request completionHandler:
      ^(NSData *data, NSURLResponse *response, NSError *error) {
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
                    [self showError:@"Port 8742 is already in use. Save any open work and close the older SangerVision service, then open SangerVision again."];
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
        [self showError:@"The local SangerVision service did not respond."];
        return;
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
