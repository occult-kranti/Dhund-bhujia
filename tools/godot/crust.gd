extends RefCounted

# RG are tangent-space gradients, B is relief, A encodes attached seasoning.
# Offset and wrap all splats so the same tile repeats without a border.
const SIZE := 512
const MASK := SIZE - 1

static func offset(x: int, y: int) -> int:
    return (y & MASK) * SIZE + (x & MASK)

static func noise_volume(key: int, freq: float, octaves: int) -> FastNoiseLite:
    var f := FastNoiseLite.new()
    f.seed = key
    f.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
    f.frequency = freq
    f.fractal_type = FastNoiseLite.FRACTAL_FBM
    f.fractal_octaves = octaves
    f.fractal_lacunarity = 2.12
    f.fractal_gain = 0.49
    return f

static func bake(key: int, rise: float, spice: float, relief: float) -> Image:
    var random := RandomNumberGenerator.new()
    random.seed = key
    var oil := noise_volume(key + 117, 0.047, 5)
    var flour := noise_volume(key + 191, 0.287, 3)
    var surface := PackedFloat32Array()
    var pixels := PackedByteArray()
    surface.resize(SIZE * SIZE)
    pixels.resize(SIZE * SIZE * 4)
    # Two orthogonal toroidal slices through volumetric simplex fields.
    # Both U and V wrap, but the two fields have different minor radii.
    var c := PackedFloat32Array()
    var s := PackedFloat32Array()
    var base := SIZE / TAU
    for k in SIZE:
        c.append(cos(k * TAU / SIZE))
        s.append(sin(k * TAU / SIZE))
    for y in SIZE:
        var v := (4 * y) & MASK
        var r := base * (1.0 + 0.25 * c[v])
        var z := base * 0.25 * s[v]
        for x in SIZE:
            var i := y * SIZE + x
            var u := (3 * x) & MASK
            var d := base * (1.0 + 0.3333333 * c[u])
            var grain := flour.get_noise_3d(d * c[y], d * s[y], base * 0.3333333 * s[u])
            var coarse := oil.get_noise_3d(r * c[x], r * s[x], z)
            var crumb := (random.randf() + random.randf() - 1.0) * 0.089
            surface[i] = 0.513 + 0.225 * coarse + 0.273 * grain + crumb
            pixels[4 * i + 3] = 128
    # Pockets from water escaping hot potato dough. Curled lips surround
    # collapsed blisters, with finer stippling around each vent.
    for _i in 9950:
        var x := random.randi_range(0, MASK)
        var y := random.randi_range(0, MASK)
        var radius := 1.01 + pow(random.randf(), 3) * 4.4
        var aspect := random.randf_range(0.75, 1.72)
        var width := ceili(radius * aspect)
        var height := ceili(radius)
        var collapse := random.randf() < 0.57
        var lift := random.randf_range(0.22, 0.49) * (-1.18 if collapse else 0.84) * rise
        var kx := 1.0 / (radius * radius * aspect * aspect)
        var ky := 1.0 / (radius * radius)
        for a in range(-width, width + 1):
            for b in range(-height, height + 1):
                var distance := (a * a * kx + b * b * ky) * random.randf_range(0.84, 1.16)
                if distance >= 1.0:
                    continue
                var lip := 2.32 if collapse else 1.52
                surface[offset(x+a, y+b)] += lift * (1.0-distance) * (1.0-lip*distance)
    # Crushed herbs, roasted pepper and the occasional salt crystal.
    for _i in roundi(2640.0 * spice):
        var x := random.randi_range(0, MASK)
        var y := random.randi_range(0, MASK)
        var t := random.randf()
        var tag := 255 if t < 0.32 else (51 if t < 0.84 else 12)
        var radius := 0.53 + pow(random.randf(), 3) * (0.94 if tag == 255 else 1.84)
        var aspect := 1.85 if tag == 12 else 1.15
        var angle := random.randf() * TAU
        var ca := cos(angle)
        var sa := sin(angle)
        var w := ceili(radius * aspect)
        for a in range(-w, w+1):
            for b in range(-w, w+1):
                var u := (ca * a + sa * b) / aspect
                var v := ca * b - sa * a
                if u*u+v*v < radius * radius * random.randf_range(0.6, 1.35):
                    var index := offset(x+a, y+b)
                    pixels[index*4+3] = tag
                    surface[index] += 0.054
    for y in SIZE:
        for x in SIZE:
            var i := offset(x,y)
            var dx := surface[offset(x-1,y)] - surface[offset(x+1,y)]
            var dy := surface[offset(x,y-1)] - surface[offset(x,y+1)]
            pixels[4*i] = clampi(roundi(128 + relief * dx * 211), 0, 255)
            pixels[4*i+1] = clampi(roundi(128 + relief * dy * 211), 0, 255)
            pixels[4*i+2] = clampi(roundi(surface[i] * 255.0), 0, 255)
    return Image.create_from_data(SIZE, SIZE, false, Image.FORMAT_RGBA8, pixels)
