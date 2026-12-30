extends SceneTree
# Render a tiny bowl from the same brass texture. Rasterize a stack of rounded
# strands with a key light in the upper left, then add a signature dark curl.
const S = 768
const MID = Vector2(384,384)
var image = Image.create(S,S,false,Image.FORMAT_RGBA8)
var light = Vector3(-0.42,-0.64,0.72).normalized()
var rng = RandomNumberGenerator.new()

func strand(a:Vector2,b:Vector2,r:float,albedo:Color,shade:bool):
    var delta = b - a
    var lo = a.min(b)-Vector2.ONE*(r+1)
    var hi = a.max(b)+Vector2.ONE*(r+1)
    for y in range(int(lo.y),ceil(hi.y)):
        for x in range(int(lo.x),ceil(hi.x)):
            var pos = Vector2(x,y)
            if pos.distance_squared_to(MID)>203*203: continue
            var t = clampf((pos-a).dot(delta)/maxf(.01,delta.length_squared()),0.,1.)
            var diff = (pos - a - delta*t)/r
            var d2 = diff.length_squared()
            if d2>1.: continue
            if shade:
                var shade_color = image.get_pixel(x,y).lerp(Color('461607'),.78)
                image.set_pixel(x,y,shade_color)
                continue
            var normal = Vector3(diff.x,diff.y,sqrt(1.-d2))
            var key = normal.dot(light)
            var glint = pow(maxf(0.,normal.dot((light+Vector3(0,0,1)).normalized())),18.)*.15
            var intensity = .7+.46*key+rng.randf_range(-.12,.12)
            var result_color = albedo*intensity+Color(glint,glint*.87,glint*.6)
            result_color.a=1.
            image.set_pixel(x,y,result_color)

func _initialize():
    var args = OS.get_cmdline_user_args()
    rng.seed=1009
    var plate = Image.load_from_file(args[0])
    if plate == null:
        quit(2)
        return
    plate.convert(Image.FORMAT_RGBA8)
    plate.resize(470,470,Image.INTERPOLATE_LANCZOS)
    image.blend_rect(plate,Rect2i(0,0,470,470),Vector2i(149,149))
    for n in range(245):
        var center = MID+Vector2.from_angle(rng.randf()*TAU)*sqrt(rng.randf())*211.
        var v = Vector2.from_angle(rng.randf()*TAU)*rng.randf_range(21,55)
        var rad = rng.randf_range(8.,12.)
        var color = Color('ffb52c').lerp(Color('ffde5f'),rng.randf())
        strand(center-v+Vector2(3,6),center+v+Vector2(3,6),rad+3.,color,true)
        strand(center-v,center+v,rad,color,false)
    # A curved sev whose silhouette remains legible under every launcher mask.
    var points = PackedVector2Array()
    for k in range(51):
        var u = k/50.
        points.append(MID+Vector2((u-.5)*270,-sin(u*TAU)*61).rotated(-.37))
    for k in range(50):
        strand(points[k]+Vector2(3,10),points[k+1]+Vector2(3,10),34.,Color('50260c'),true)
    # A swept tube drawn by nearest-segment distance avoids seam highlights.
    for y in range(215,552):
        for x in range(190,578):
            var p = Vector2(x,y)
            var d = Vector2(200.,200.)
            for k in range(50):
                var a = points[k]
                var b = points[k+1]
                var q = p-Geometry2D.get_closest_point_to_segment(p,a,b)
                if q.length_squared()<d.length_squared(): d=q
            if d.length_squared()>35*35: continue
            d=d/35
            var normal = Vector3(d.x,d.y,sqrt(maxf(0.,1.-d.length_squared())))
            var spec = pow(maxf(0.,normal.dot((light+Vector3(0,0,1)).normalized())),24.)*.21
            var color = Color('9b3314')*(.6+.47*normal.dot(light)+rng.randf_range(-.08,.08))+Color(spec,spec*.6,spec*.3)
            color.a=1.
            image.set_pixel(x,y,color)
    image.resize(432,432,Image.INTERPOLATE_LANCZOS)
    quit(image.save_png(args[1]))
