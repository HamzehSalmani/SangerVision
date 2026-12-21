import AppKit
let folder=CommandLine.arguments[1]
for n in [16,32,64,128,256,512,1024] {
    let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)!
    let ctx=NSGraphicsContext.current!.cgContext
    ctx.scaleBy(x:CGFloat(n)/100,y:CGFloat(n)/100)
    NSColor(calibratedRed:0.035,green:0.47,blue:0.44,alpha:1).setFill()
    NSBezierPath(roundedRect:NSRect(x:5,y:5,width:90,height:90),xRadius:20,yRadius:20).fill()
    ctx.setLineCap(.round)
    for j in 0...1{
        ctx.setStrokeColor((j==0 ? NSColor.white : NSColor(calibratedRed:0.57,green:1,blue:0.84,alpha:1)).cgColor)
        ctx.setLineWidth(5)
        for i in 0...120{
            let u=Double(i)/120
            let v=sin(u*2*Double.pi)*(j==0 ? 1.0 : -1.0)*15
            let point=CGPoint(x:24+52*u-v,y:24+52*u+v)
            if i==0{ctx.move(to:point)}else{ctx.addLine(to:point)}
        }
        ctx.strokePath()
    }
    ctx.setLineWidth(2.8)
    for i in [0.16,0.26,0.36,0.64,0.74,0.84]{
        let v=abs(sin(i*2*Double.pi))*13, a=24+52*i
        ctx.move(to:CGPoint(x:a-v,y:a+v));ctx.addLine(to:CGPoint(x:a+v,y:a-v));ctx.strokePath()
    }
    try! rep.representation(using:.png,properties:[:])!.write(to: URL(fileURLWithPath:folder+"/\(n).png"))
}
