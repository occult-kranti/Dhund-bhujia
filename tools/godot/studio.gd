extends Control

const Crust = preload("res://crust.gd")
const OUTPUT := "../../dist/assets/fried.png"
var key := 71824
var rise := 1.0
var spice := 1.0
var relief := 1.0

var mat := ShaderMaterial.new()
var viewport: SubViewport
var status: Label
var swatch: Node3D

func _ready() -> void:
    if "--bake" in OS.get_cmdline_user_args():
        var start := Time.get_ticks_msec()
        var tile := Crust.bake(key, rise, spice, relief)
        var result := save_map(tile)
        print("Crust bake completed in ", Time.get_ticks_msec()-start, " ms")
        get_tree().quit(result)
        return
    build_ui()
    redraw(false)
    if "--smoke" in OS.get_cmdline_user_args():
        print("Preview controls and ", swatch.get_child_count(), " strand meshes ready")
        get_tree().quit(0)

func save_map(tile: Image) -> int:
    var path := ProjectSettings.globalize_path("res://").path_join(OUTPUT).simplify_path()
    var code := tile.save_png(path)
    if code != OK:
        push_error("Could not save " + path + " (" + error_string(code) + ")")
    else:
        print("Baked ", tile.get_size(), " to ", path)
    return code

func make_label(words: String, size: int, parent: Control) -> Label:
    var label := Label.new()
    label.text = words
    label.add_theme_font_size_override("font_size", size)
    label.add_theme_color_override("font_color", Color("ffedc0"))
    parent.add_child(label)
    return label

func control(words: String, property: String, parent: Control) -> void:
    var label := make_label(words + "   1.00", 16, parent)
    var slider := HSlider.new()
    slider.min_value = 0.0
    slider.max_value = 2.0
    slider.step = 0.05
    slider.value = 1.0
    slider.custom_minimum_size.y = 26
    slider.value_changed.connect(func(value):
        set(property, value)
        label.text = words + "   %.2f" % value
        status.text = "Rebuild to preview changes."
    )
    parent.add_child(slider)

func build_ui() -> void:
    viewport = SubViewport.new()
    swatch = Node3D.new()
    var frame := MarginContainer.new()
    add_child(frame)
    frame.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    for side in ["top","bottom","left","right"]:
        frame.add_theme_constant_override("margin_"+side, 28)
    var split := HBoxContainer.new()
    frame.add_child(split)
    split.add_theme_constant_override("separation", 28)
    var screen := SubViewportContainer.new()
    screen.stretch = true
    screen.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    split.add_child(screen)
    screen.add_child(viewport)
    viewport.own_world_3d = true
    viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
    viewport.add_child(swatch)
    var camera := Camera3D.new()
    camera.projection = Camera3D.PROJECTION_ORTHOGONAL
    camera.size = 6.4
    camera.position.z = 12
    viewport.add_child(camera)
    mat.shader = load("res://crust.gdshader")
    for i in 3:
        swatch.add_child(strand(i))

    var box := VBoxContainer.new()
    box.custom_minimum_size.x = 300
    box.add_theme_constant_override("separation", 9)
    split.add_child(box)
    make_label("DHUND BHUJIA", 16, box)
    make_label("Crust Studio", 32, box)
    make_label("Noise seed", 15, box)
    var input := SpinBox.new()
    input.min_value = 0
    input.max_value = 999999
    input.value = key
    input.value_changed.connect(func(value):
        key = int(value)
        status.text = "Rebuild to preview changes."
    )
    box.add_child(input)
    control("Blisters", "rise", box)
    control("Masala", "spice", box)
    control("Surface relief", "relief", box)
    make_label("Turn the strands", 16, box)
    var roll := HSlider.new()
    roll.min_value = -48
    roll.max_value = 48
    roll.step = 1
    roll.value_changed.connect(func(value):
        swatch.rotation_degrees.x = value
        viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
    )
    box.add_child(roll)
    for exporting in [false,true]:
        var button := Button.new()
        button.custom_minimum_size.y = 42
        button.text = "Export game texture" if exporting else "Rebuild preview"
        button.pressed.connect(redraw.bind(exporting))
        box.add_child(button)
    status = make_label("", 14, box)
    status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART

func redraw(exporting: bool) -> void:
    var tile := Crust.bake(key, rise, spice, relief)
    if exporting:
        var result := save_map(tile)
        status.text = "Saved dist/assets/fried.png" if result == OK else error_string(result)
    else:
        status.text = "Preview ready. Export to use it in the game."
    tile.generate_mipmaps()
    mat.set_shader_parameter("crust", ImageTexture.create_from_image(tile))
    viewport.render_target_update_mode = SubViewport.UPDATE_ONCE

func strand(index: int) -> MeshInstance3D:
    var mesh := MeshInstance3D.new()
    var tool := SurfaceTool.new()
    tool.begin(Mesh.PRIMITIVE_TRIANGLES)
    var rows := 56
    var sides := 32
    var phase := 1.93 * index
    for j in rows + 1:
        var u := float(j) / rows
        var bend := sin(u * 6.0 + phase) * 0.24
        var centre := Vector3((u-.5)*6.0,bend,0)
        for k in sides + 1:
            var v := float(k)/sides
            var a := v * TAU
            var n := Vector3(0,cos(a),sin(a))
            var r := 0.68 + .025*cos(u*31.0+phase)+.04*sin(3*a+u*4.4)+.021*cos(5*a-u*13.)
            var cap := minf(1.,minf(u,1.-u)*24.)
            n.x = -.19*cos(u*6.+phase)*n.y
            n.x += (1.-cap)*signf(u-.5)
            n = n.normalized()
            tool.set_normal(n)
            tool.set_uv(Vector2(.21*u+index*.27,.147*v+.1*index))
            tool.set_color(Color(.20 + .29*index,0.,0.))
            tool.add_vertex(centre+Vector3(0,cos(a),sin(a))*r*cap)
            if j < rows and k < sides:
                var h := j*(sides+1)+k
                for t in [h,h+sides+1,h+1,h+1,h+sides+1,h+sides+2]:
                    tool.add_index(t)
    tool.generate_tangents()
    mesh.mesh = tool.commit()
    mesh.material_override = mat
    mesh.position.y = (1-index)*1.82
    mesh.rotation.z = .07*(index-1)
    return mesh
