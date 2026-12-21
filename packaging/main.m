#import <Foundation/Foundation.h>
#include <unistd.h>
int main(){
 @autoreleasepool{
 NSString *base=[[NSBundle mainBundle] resourcePath];
 const char *py=[[base stringByAppendingPathComponent:@"python/bin/python3.12"] fileSystemRepresentation];
 const char *app=[[base stringByAppendingPathComponent:@"vision/start.py"] fileSystemRepresentation];
 execl(py,py,"-I","-B",app,(char*)NULL);
 return 1;
 }
}
