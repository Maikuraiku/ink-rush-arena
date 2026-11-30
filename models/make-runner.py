"""Build Ink Runner in Blender and render the eight gameplay headings for both teams.

Run blender -b --factory-startup --python /absolute/path/to/make-runner.py
The editable hero is saved beside this script. Sheets are saved in ../public.
"""

import math
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT.parent / "public"
CELL = 160
CELL_WIDTH = 3.65
ELEVATION = math.radians(53)
scene = bpy.context.scene
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"
scene.view_settings.exposure = 0
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.76, 0.82, 1, 1)
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.36
bpy.context.preferences.filepaths.save_version = 0


def linear(value):
    color = value / 255
    return color / 12.92 if color <= 0.04045 else ((color + 0.055) / 1.055) ** 2.4


def tint(material, hex_value):
    value = tuple(linear(int(hex_value[i : i + 2], 16)) for i in (0, 2, 4)) + (1,)
    material.diffuse_color = value
    material.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = value


def finish(name, color, roughness=0.38, metallic=0.05):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    tint(material, color)
    return material


enamel = finish("Crew / painted enamel", "C3F415", 0.32)
trim = finish("Crew / dark enamel", "789918")
tire = finish("Graphite / rubber seams", "20222D", 0.5)
visor = finish("Night / visor glass", "101F34", 0.20, 0.18)
steel = finish("Titanium / fittings", "B6BAC3", 0.26, 0.50)
cream = finish("Ivory / face rim", "FFEFCB", 0.38)
eye = finish("Pool / optic", "6AF3D7", 0.23)
optic_shader = eye.node_tree.nodes["Principled BSDF"]
optic_shader.inputs["Emission Color"].default_value = eye.diffuse_color
optic_shader.inputs["Emission Strength"].default_value = 0.35

robot = bpy.data.collections.new("INK RUNNER / parts")
scene.collection.children.link(robot)


def part(name, material):
    obj = bpy.context.object
    obj.name = name
    for collection in list(obj.users_collection):
        collection.objects.unlink(obj)
    robot.objects.link(obj)
    obj.data.materials.append(material)
    return obj


def soften(obj, width):
    bevel = obj.modifiers.new("Soft machined edges", "BEVEL")
    bevel.width = width
    bevel.segments = 3
    normal = obj.modifiers.new("Face-weighted normals", "WEIGHTED_NORMAL")
    normal.keep_sharp = True


def box(name, xyz, dimensions, material, width=0.04):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz)
    obj = part(name, material)
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    soften(obj, width)
    return obj


def ball(name, xyz, radii, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, location=xyz)
    obj = part(name, material)
    obj.scale = radii
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def tube(name, start, end, radius, material, width=0.028):
    a, b = Vector(start), Vector(end)
    direction = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=radius, depth=direction.length, location=(a+b)/2)
    obj = part(name, material)
    obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    soften(obj, width)
    return obj


def can(name, x, y, base, top, radius, material):
    return tube(name, (x,y,base), (x,y,top), radius, material)


def cable(name, points, radius, material):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 8
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points)-1)
    for point, coordinates in zip(spline.bezier_points, points):
        point.co = coordinates
        point.handle_left_type = point.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, curve)
    robot.objects.link(obj)
    curve.materials.append(material)


# Piston legs and boots. One foot leads to give the can a skating stance.
for side in (-1, 1):
    x = side * 0.34
    y = side * 0.10
    box("Boot / tread", (x,y-.07,.135), (.50,.74,.20), tire, .08)
    box("Boot / toe cap", (x,y-.11,.25), (.46,.63,.21), cream, .09)
    box("Boot / enamel toe", (x,y-.24,.29), (.445,.32,.14), trim, .05)
    can("Piston / steel", x,y+.06,.28,.53,.145,steel)
    ball("Hip / rubber", (x,y+.05,.56), (.20,.19,.19), tire)

can("Canister / bottom seam", 0,0,.56,.75,.585,tire)
can("Canister / enamel drum", 0,0,.70,1.77,.65,enamel)
can("Canister / bottom rim", 0,0,.69,.84,.66,trim)
can("Canister / rolled lid seam", 0,0,1.67,1.82,.687,tire)
can("Canister / metal lip", 0,0,1.76,1.86,.67,cream)
can("Canister / circular lid", 0,0,1.825,1.91,.595,enamel)
can("Actuator / gasket", 0,0,1.90,2.0,.27,tire)
can("Actuator / ivory button", 0,0,1.985,2.22,.225,cream)
tube("Actuator / small outlet",(0,-.207,2.11),(0,-.234,2.11),.080,tire,.008)

# A protruding round lens reads even on the small game canvas.
tube("Eye / alloy mount",(0,-.48,1.30),(0,-.675,1.30),.462,tire)
tube("Eye / ivory rim",(0,-.668,1.30),(0,-.721,1.30),.409,cream,.012)
ball("Eye / tinted dome",(0,-.716,1.30),(.355,.113,.350),visor)
ball("Eye / luminous iris",(.030,-.816,1.32),(.179,.033,.185),eye)
ball("Eye / pupil",(.051,-.846,1.31),(.084,.014,.102),visor)
ball("Eye / catchlight",(-.015,-.861,1.40),(.040,.010,.044),cream)
for side in (-1,1):
    ball("Shoulder / pivots", (side*.63,-.01,1.21), (.192,.200,.19), tire)

# Dual rear tank, wrist hose and paint projector; no external textures are required.
for x in (-.24,.24):
    can("Tank / cylinder",x,.55,.78,1.60,.203,cream)
    can("Tank / enamel",x,.55,.92,1.44,.215,trim)
    can("Tank / top fitting",x,.55,1.59,1.71,.115,steel)
    can("Tank / retaining belt",x,.55,1.10,1.22,.219,tire)
box("Tank / pressure block",(0,.63,1.52),(.68,.25,.14),tire,.05)
cable("Feed / flexible hose",[(.24,.67,1.6),(.68,.65,1.41),(.91,.40,.70),(.94,-.05,.82)],.067,tire)
tube("Shoulder / left strut",(-.65,-.03,1.19),(-.79,-.24,.91),.128,steel)
ball("Glove / left",(-.79,-.28,.85),(.187,.185,.19),tire)
box("Glove / shield",(-.81,-.32,.93),(.275,.23,.16),enamel,.05)
tube("Shoulder / right strut",(.62,.00,1.19),(.77,-.24,.99),.137,steel)
box("Wrist / right grip",(.77,-.32,.98),(.285,.29,.31),tire,.075)
tube("Projector / barrel",(.79,-.09,1.04),(.79,-1.02,1.04),.203,enamel)
tube("Projector / rear ring",(.79,-.10,1.04),(.79,-.22,1.04),.220,tire)
tube("Projector / front cuff",(.79,-.68,1.04),(.79,-.85,1.04),.221,cream)
tube("Projector / muzzle",(.79,-.96,1.04),(.79,-1.12,1.04),.243,tire)
tube("Projector / outlet ring",(.79,-1.115,1.04),(.79,-1.143,1.04),.169,trim,.006)
tube("Projector / aperture",(.79,-1.14,1.04),(.79,-1.151,1.04),.105,visor,.004)


def sun(name, rotation, energy, angle):
    data = bpy.data.lights.new(name, "SUN")
    data.energy = energy
    data.angle = math.radians(angle)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.rotation_euler = tuple(math.radians(n) for n in rotation)


sun("Softbox / key", (28,-32,-34), 3.15, 18)
sun("Softbox / rim", (-40,25,25), 1.75, 22)

camera_data=bpy.data.cameras.new("Gameplay / orthographic camera")
camera=bpy.data.objects.new("Camera / eight headings",camera_data)
scene.collection.objects.link(camera)
scene.camera=camera
camera_data.type="ORTHO"
view=Vector((0,-math.cos(ELEVATION),math.sin(ELEVATION)))
up=Vector((0,math.sin(ELEVATION),math.cos(ELEVATION)))
target=up*(30*CELL_WIDTH/CELL)
camera.location=target+view*16
camera.rotation_euler=(-view).to_track_quat("-Z","Y").to_euler()
camera_data.ortho_scale=CELL_WIDTH
scene.render.resolution_x=scene.render.resolution_y=CELL
scene.render.filepath="//../public/runner-hero.png"
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=="VIEW_3D":
            area.spaces.active.region_3d.view_perspective="CAMERA"
            area.spaces.active.shading.color_type="MATERIAL"
            area.spaces.active.overlay.show_overlays=False
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"ink-runner.blend"))

# One orthographic render per team ensures identical lighting across headings.
scene.collection.children.unlink(robot)
for heading in range(8):
    instance=bpy.data.objects.new("Heading %d"%heading,None)
    scene.collection.objects.link(instance)
    instance.instance_type="COLLECTION"
    instance.instance_collection=robot
    instance.location.x=(heading-3.5)*CELL_WIDTH
    instance.rotation_euler.z=math.radians(90-45*heading)
camera_data.ortho_scale=CELL_WIDTH*8
scene.render.resolution_x=CELL*8
PUBLIC.mkdir(exist_ok=True)
for name,base,accent in [("lime","C3F415","789918"),("pink","FF278F","B01967")]:
    tint(enamel,base)
    tint(trim,accent)
    scene.render.filepath=str(PUBLIC/("runner-"+name+".png"))
    bpy.ops.render.render(write_still=True)
