"""Build the original soda-powered mascot and export the runtime puppet.
Run Blender in background mode with --factory-startup --python build_mochi.py.
The editable file retains individual components. The GLB batches them by pivot.
"""
import math
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "public" / "assets"
ASSETS.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.world = bpy.data.worlds.new("Blue hour")
scene.world.color = (0.45, 0.55, 0.75)
scene.render.engine = "CYCLES"
scene.cycles.samples = 32
scene.render.resolution_x = scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.view_settings.view_transform = "Standard"
PI = math.pi


def srgb(hex_string):
    def linear(value):
        v = int(value, 16) / 255
        return v / 12.92 if v <= 0.04045 else ((v + .055) / 1.055) ** 2.4

    return tuple(linear(hex_string[n:n + 2]) for n in (0, 2, 4)) + (1.0,)


def enamel(name, value, roughness=.32, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = srgb(value)
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = m.diffuse_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metal
    return m


soda = enamel("Soda", "0FD5CB", .27)
edge = enamel("DeepSoda", "0088AB", .32)
light = enamel("Foam", "A4FFF1", .25)
shell = enamel("Porcelain", "F2EFE6", .27)
steel = enamel("Steel", "CFD6D9", .22, .89)
gunmetal = enamel("Gunmetal", "424C56", .31, .72)
copper = enamel("Brass", "D89232", .245, .78)
gasket = enamel("Gasket", "19212B", .72)
cloth = enamel("Canvas", "F7A92F", .69)
visor = enamel("Visor", "142643", .21, .06)
rubber = enamel("Rubber", "232B36", .63)
lemon = enamel("Lemon", "FFB31F", .265, .12)
peach = enamel("Cheek", "FF827F", .34)
eye = enamel("EyeLight", "C2FFFF", .22)
glint = enamel("Spark", "FFFFFF", .25)
parts = {}
origins = {}


def group(name, xyz):
    global current
    current = name
    parts[name] = []
    origins[name] = xyz


def style(obj, name, material, smooth=True):
    obj.name = name
    obj.data.materials.append(material)
    for polygon in obj.data.polygons:
        polygon.use_smooth = smooth
    parts[current].append(obj)
    return obj


def orb(name, xyz, radii, material, seg=20, rows=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rows, location=xyz)
    obj = bpy.context.object
    obj.scale = radii
    return style(obj, name, material)


def softened(obj, bevel, segments=3):
    if bevel:
        mod = obj.modifiers.new("Candy edges", "BEVEL")
        mod.width = bevel
        mod.segments = segments
        mod.harden_normals = True
        mod = obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
        mod.keep_sharp = True
    return obj


def block(name, xyz, size, material, bevel=.04):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    style(obj, name, material)
    return softened(obj, min(bevel, min(size) * .48), 5 if bevel >= .07 else 3)


def tube(name, a, b, radius, material, bevel=.012, sides=20):
    if radius >= .13 and sides == 20:
        sides = 32
    v = Vector(b) - Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=v.length,
                                      location=(Vector(a) + Vector(b)) * .5)
    obj = bpy.context.object
    obj.rotation_euler = v.to_track_quat("Z", "Y").to_euler()
    style(obj, name, material)
    obj.data.polygons[-1].use_smooth = False
    obj.data.polygons[-2].use_smooth = False
    return softened(obj, min(radius * .35, bevel, v.length * .4), 2)


def path(name, points, radius, material):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 5
    data.bevel_depth = radius
    data.bevel_resolution = 2
    data.use_fill_caps = True
    spline = data.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for point, position in zip(spline.bezier_points, points):
        point.co = position
        point.handle_left_type = point.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.data.materials.append(material)
    parts[current].append(obj)
    return obj


def ear(sign, inset):
    points = [(.205, 1.875), (.683, 1.795), (.643, 2.306)]
    center = (.52, 1.982)
    scale = .56 if inset else 1
    front, back = (-.244, -.213) if inset else (-.224, .095)
    vertices = [(sign * (center[0] + (x - center[0]) * scale), y,
                 center[1] + (z - center[1]) * scale) for y in (front, back) for x, z in points]
    faces = [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
    if sign < 0:
        faces = [tuple(reversed(face)) for face in faces]
    mesh = bpy.data.meshes.new("Kitten ear")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Kitten ear", mesh)
    scene.collection.objects.link(obj)
    style(obj, "Peach insert" if inset else "Kitten ear", peach if inset else soda)
    softened(obj, .015 if inset else .084, 6)


def star(name, xyz, radius, material, spin=0):
    """Extruded round-tipped star in the plane of the visor."""
    front = []
    for i in range(10):
        a = spin + i * PI / 5
        r = radius * (.53 if i % 2 else 1)
        front.append((-r * math.sin(a), -.014, r * math.cos(a)))
    vertices = front + [(x, .014, z) for x, _, z in front]
    faces = [tuple(range(10)), tuple(range(19, 9, -1))]
    for i in range(10):
        j = (i + 1) % 10
        faces.append((j, i, i + 10, j + 10))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = xyz
    scene.collection.objects.link(obj)
    return softened(style(obj, name, material), .009, 3)


def faceplate():
    """Join the lens, rolled porcelain lip and dark seal along shared loops."""
    seg = 88
    center = 1.457
    vertices = [(0, -.71, center)]
    faces, materials = [], []
    previous = None

    def ring(width, height, y, slot):
        nonlocal previous
        start = len(vertices)
        for i in range(seg):
            a = i * 2 * PI / seg
            vertices.append((width * math.cos(a), y, center + height * math.sin(a)))
        for i in range(seg):
            j = (i + 1) % seg
            face = (0, start+i, start+j) if previous is None else (
                previous+i, start+i, start+j, previous+j)
            faces.append(face)
            materials.append(slot)
        previous = start

    for k in range(1, 16):
        a = k * 1.182 / 15
        ring(.626 * math.sin(a), .409 * math.sin(a), -.414 - .296 * math.cos(a), 0)
    # A continuous rubber seal and turned aluminium bezel sit between the
    # curved glass and the painted shell. Each ring has a different finish.
    ring(.583, .382, -.524, 3)
    ring(.588, .387, -.528, 3)
    ring(.593, .392, -.530, 4)
    ring(.596, .395, -.530, 4)
    ring(.598, .397, -.526, 3)
    for width, height, y in [
        (.605, .404, -.523),
        (.628, .424, -.499), (.651, .443, -.464), (.671, .461, -.415),
        (.683, .473, -.371), (.683, .473, -.358)
    ]:
        ring(width, height, y, 1)
    for width, height, y in [
        (.688, .478, -.357), (.699, .492, -.344), (.703, .496, -.318),
        (.701, .494, -.262), (.68, .475, -.191), (.655, .454, -.118)
    ]:
        ring(width, height, y, 3 if width < .69 else 4)
    mesh = bpy.data.meshes.new("Continuous visor")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Continuous visor", mesh)
    scene.collection.objects.link(obj)
    style(obj, "Continuous visor", visor)
    mesh.materials.append(shell)
    mesh.materials.append(edge)
    mesh.materials.append(gasket)
    mesh.materials.append(steel)
    for polygon, slot in zip(mesh.polygons, materials):
        polygon.material_index = slot


def fastener(p, n, radius=.013):
    # Low-profile cap screw with a dark six-sided drive.
    v, axis = Vector(p), Vector(n).normalized()
    tube("Stainless fastener", v-axis*.004, v+axis*.004, radius, steel, .002, 12)
    tube("Hex socket", v+axis*.003, v+axis*.0046, radius*.49, gasket, 0, 6)


# Rubber boots have separate pivots, so they can step and tuck up in flight.
for sign, side in [(-1, "R"), (1, "L")]:
    x = sign * .235
    group("Boot" + side, (x, 0, .54))
    tube("Ankle", (x, 0, .22), (x, 0, .55), .127, rubber)
    block("Sole", (x, -.067, .085), (.367, .475, .166), rubber, .075)
    block("Shoe", (x, -.067, .197), (.38, .47, .225), shell, .1)
    block("Soda toe", (x, -.212, .202), (.371, .228, .185), soda, .08)
    tube("Ankle ring", (x, .011, .284), (x, .011, .365), .18, soda)
    tube("Boot piping", (x, .011, .312), (x, .011, .335), .184, light, .006)
    block("Toe welt", (x, -.085, .128), (.386, .508, .047), edge, .021)
    block("Heel patch", (x, .167, .185), (.175, .036, .078), lemon, .02)
    for i in range(5):
        block("Grip tread", (x, -.234+.086*i, .032), (.346, .051, .058), gasket, .009)
    tube("Boot hinge", (x+sign*.158,.025,.285),(x+sign*.191,.025,.285),.049,gunmetal,.006,18)
    fastener((x+sign*.191,.025,.285),(sign,0,0),.022)
    for side in [-1,1]:
        block("Reflective heel insert", (x+side*.053,.186,.19), (.026,.006,.041), shell, .002)
    tube("Boot collar ferrule", (x,.011,.349), (x,.011,.377), .17, steel, .005, 32)

group("Coat", (0, 0, .63))
orb("Suit", (0, .012, .637), (.412, .331, .408), shell, 28, 16)
orb("Apron", (0, -.076, .668), (.374, .318, .285), soda, 28, 16)
tube("Hood seal", (0, 0, .858), (0, 0, 1.026), .34, rubber)
orb("Scarf", (0, -.02, .935), (.46, .38, .105), cloth, 40, 20)
orb("Knot", (.331, -.274, .90), (.138, .095, .10), cloth)
tube("Badge rim", (0, -.365, .685), (0, -.411, .685), .126, steel, .016, 32)
tube("Chest patch", (0, -.4, .685), (0, -.43, .685), .109, shell, .013, 32)
star("Star pin", (0, -.433, .685), .092, lemon, -.19)
for x in [-.182, .182]:
    orb("Stud", (x, -.35, .73), (.022, .012, .022), light, 12, 8)
# Two lime wedges printed on the back of a tall soda can.
block("Harness", (0, .283, .778), (.588, .27, .605), rubber, .091)
tube("Can", (0, .53, .456), (0, .53, 1.158), .268, soda, .036, 28)
for z in [.452, 1.13]:
    tube("Can seam", (0, .53, z-.033), (0, .53, z+.042), .284, steel)
tube("Lid", (0, .53, 1.166), (0, .53, 1.23), .19, lemon)
tube("Pop tab", (0, .53, 1.204), (0, .53, 1.263), .096, rubber)
tube("Can stripe", (0, .53, .521), (0, .53, .582), .272, edge)
tube("Can badge", (0, .783, .842), (0, .813, .842), .16, shell)
tube("Can citrus", (0, .804, .842), (0, .825, .842), .129, lemon)
for angle in [0, PI / 3, PI * 2 / 3]:
    dx, dz = math.cos(angle) * .117, math.sin(angle) * .117
    tube("Wedge", (-dx, .827, .842-dz), (dx, .827, .842+dz), .010, shell, .003, 8)
for z in [.555,1.063]:
    tube("Tank strap", (0,.53,z-.027), (0,.53,z+.027),.276,gunmetal,.004,32)
    tube("Tank strap edge", (0,.53,z+.018), (0,.53,z+.029),.279,steel,.003,32)
    block("Catch", (0,.804,z), (.103,.034,.068),steel,.009)
    block("Toggle", (0,.829,z), (.056,.016,.043),rubber,.005)
    for side in [-1,1]:
        fastener((side*.08,.795,z),(side*.27,.96,0))
for side in [-1,1]:
    x=.294*side
    tube("Supply pipe", (x,.502,.659),(x,.502,.976),.028,steel,.005,16)
    for z in [.641,.976]:
        tube("Swage", (x,.502,z-.033),(x,.502,z+.033),.043,copper,.004,12)
        tube("Clamp", (x,.502,z-.015),(x,.502,z+.015),.046,gunmetal,0,8)
    fastener((.198*side,-.34,.716),(side*.4,-1,0),.014)
path("Feed hose", [(-.12,.64,.515),(-.365,.666,.453),(-.548,.444,.573),(-.644,.061,.674)], .053, rubber)

group("Helmet", (0, 0, 1.295))
orb("Mochi helmet", (0, 0, 1.478), (.755, .597, .589), soda, 56, 32)
for sign in [-1,1]:
    ear(sign, False)
    ear(sign, True)
    tube("Ear pad", (.63*sign, -.012, 1.395), (.756*sign, -.012, 1.395), .208, shell)
    tube("Pad inset", (.735*sign, -.012, 1.395), (.783*sign, -.012, 1.395), .151, edge)
    tube("Pad cap", (.766*sign, -.012, 1.395), (.807*sign, -.012, 1.395), .111, lemon)
    tube("Headset centre", (.795*sign, -.012, 1.395), (.817*sign, -.012, 1.395), .073, shell)
    tube("Signal light", (.814*sign, -.012, 1.395), (.827*sign, -.012, 1.395), .05, soda)
    tube("Headphone gasket", (.705*sign,-.012,1.395),(.728*sign,-.012,1.395), .211, gasket, .004,32)
    tube("Headphone trim", (.738*sign,-.012,1.395),(.757*sign,-.012,1.395), .21, steel, .006,32)
    for i in range(10):
        a=i*math.pi/5
        y=-.012+.13*math.cos(a)
        z=1.395+.13*math.sin(a)
        tube("Audio port",(.778*sign,y,z),(.785*sign,y,z),.009,gasket,0,8)
    for n in [-1,1]:
        fastener((.758*sign,-.012+n*.172,1.395),(sign,0,0),.015)
    for i in range(3):
        x=sign*(.484+i*.037)
        slot=block("Intake slit",(x,-.244,1.928+i*.005),(.014,.005,.053),gasket,.002)
        slot.rotation_euler[1]=sign*.19
star("Lucky star", (.565, -.258, 1.917), .097, lemon, -.25)
orb("Ear stud", (.633, -.227, 2.035), (.026, .023, .026), shell, 12, 8)
# A wave of fizz hugs the back of the helmet during the chase camera view.
for offset, width, paint in [(0, .022, light), (-.055, .009, edge)]:
    points = []
    for i in range(13):
        a = (i / 12 - .5) * 2.72
        z = 1.378 + .081 * math.sin(3.75*a + .32) + offset
        r = math.sqrt(1 - ((z - 1.478) / .589)**2)
        points.append((.755 * r * math.sin(a), .597 * r * math.cos(a), z))
    path("Fizz stripe", points, width, paint)

# Pillow-like visor with a broad forehead and a tiny cat smile.
faceplate()
for angle in [24,58,122,156,204,238,302,336]:
    a=math.radians(angle)
    x,z=.637*math.cos(a),.433*math.sin(a)
    fastener((x,-.484,1.457+z),(.75*math.cos(a),-1,.86*math.sin(a)), .0125)
for ring_y, rad, mat in [(.077,.0058,gasket),(.09,.003,steel)]:
    r=math.sqrt(1-(ring_y/.597)**2)
    data=[(.755*r*math.cos(a*math.pi/12),ring_y,1.478+.589*r*math.sin(a*math.pi/12)) for a in range(24)]
    seam=path("Shell parting line",data,rad,mat)
    seam.data.splines[0].use_cyclic_u=True
for sign in [-1, 1]:
    cheek = orb("Blush", (sign*.388, -.638, 1.337), (.081, .022, .040), peach, 24, 14)
    cheek.rotation_euler[2] = sign * .34
    cheek.rotation_euler[0] = .21
    for shift in [-.019, .019]:
        stripe = orb("Rosy streak", (sign*.388 + shift, -.66 + sign * shift * .34, 1.339),
                     (.0075, .005, .019), shell, 10, 6)
        stripe.rotation_euler[1] = .41
points = [(-.099,-.694,1.356),(-.056,-.699,1.321),(0,-.705,1.352),(.056,-.699,1.321),(.099,-.694,1.356)]
path("Happy mouth", points, .014, eye)
for p in [points[0], points[-1]]:
    orb("Smile corner", p, (.014, .014, .014), eye, 10, 6)
for j in range(5):
    x=-.41+.044*j
    z=1.655+.012*math.cos(j*.8)
    def vent_position(alt):
        return (x,.598*math.sqrt(1-(x/.755)**2-((alt-1.478)/.589)**2),alt)
    path("Heat sink slots",[vent_position(z+off) for off in [-.055,0,.055]],.009, gasket)
for side in [-1,1]:
    for alt in [1.31,1.615]:
        x=side*.519
        y=.597*math.sqrt(1-(x/.755)**2-((alt-1.478)/.589)**2)
        fastener((x,y,alt),(x/.755**2,y/.597**2,(alt-1.478)/.589**2),.019)
for i in range(3):
    block("Status window",((i-1)*.045, .594, 1.521),(.032,.021,.022),gunmetal,.006)
    block("Cell diode",((i-1)*.045, .605, 1.521),(.022,.005,.012),eye,.002)
# A matching enamel pin, visible over the left shoulder in a match.
pin = star("Rear enamel star", (.316, .512, 1.674), .133, lemon, .23)
normal = Vector((.316/.755**2, .512/.597**2, .196/.589**2)).normalized()
pin.rotation_euler = Vector((0, -1, 0)).rotation_difference(normal).to_euler()
for x, y, z in [(.181, .536, 1.69), (.239, .476, 1.77)]:
    orb("Tiny candy pearl", (x, y, z), (.031, .031, .031), shell, 12, 8)

# The eyes are attached to the head after loading, with an independent blink.
group("Eyes", (0, -.672, 1.491))
for sign in [-1, 1]:
    x=sign*.242
    orb("Eye glow", (x, -.679, 1.49), (.083, .033, .143), eye, 28, 16)
    orb("Catchlight", (x-.018, -.701, 1.549), (.035, .017, .046), glint, 18, 12)
    orb("Tiny reflection", (x+.025, -.708, 1.463), (.014, .01, .019), glint, 12, 8)

group("Paw", (.408, 0, .826))
tube("Sleeve", (.369, 0, .86), (.543, -.07, .644), .139, soda)
tube("Cuff", (.507, -.063, .684), (.563, -.088, .616), .151, lemon)
orb("Mitten", (.567, -.122, .568), (.149, .16, .155), shell)
orb("Thumb", (.461, -.196, .574), (.077, .073, .088), shell, 14, 8)

orb("Paw pad", (.582, -.273, .56), (.068, .017, .048), peach, 16, 10)
for dx in [-.06, 0, .06]:
    z = .644 - abs(dx) * .33
    orb("Toe bean", (.579+dx, -.263, z), (.023, .014, .024), peach, 12, 8)

group("Blaster", (-.467, -.014, .80))
tube("Sleeve", (-.369, .04, .835), (-.548, -.09, .721), .151, soda)
orb("Mitten", (-.58, -.183, .681), (.158,.165,.168), shell)
block("Handle", (-.605, -.245, .688), (.157, .189, .358), rubber, .04)
tube("Squirter", (-.612,-.08,.836),(-.612,-.722,.836),.183, lemon, .042)
tube("Grip", (-.612,-.111,.836),(-.612,-.34,.836),.202, soda, .033)
for y in [-.42, -.49, -.56]:
    tube("Barrel ridge",(-.612,y,.836),(-.612,y-.027,.836),.192, steel)
tube("Muzzle sleeve",(-.612,-.655,.836),(-.612,-.871,.836),.219, shell, .037)
tube("Nozzle band",(-.612,-.719,.836),(-.612,-.779,.836),.223,soda,.008)
for a in [0, PI * 2 / 3, PI * 4 / 3]:
    x = -.612 + math.sin(a) * .183
    z = .836 + math.cos(a) * .183
    tube("Bolt", (x,-.863,z), (x,-.883,z), .018, copper, .004, 12)
for y in [-.351,-.629]:
    tube("Coupling",(-.612,y,.836),(-.612,y-.035,.836),.20,gunmetal,.005,32)
for y in [-.788,-.704]:
    tube("Nozzle retaining ring",(-.612,y,.836),(-.612,y-.018,.836),.222,steel,.003,40)
for i in range(12):
    a=i*math.pi/6
    x,z=-.612+math.sin(a)*.202,.836+math.cos(a)*.202
    tube("Hand grip ribs",(x,-.154,z),(x,-.309,z),.009,rubber,.002,8)
tube("Muzzle tip",(-.612,-.857,.836),(-.612,-.932,.836),.156, gunmetal)
tube("Muzzle",(-.612,-.921,.836),(-.612,-.966,.836),.122, visor)
orb("Foam core",(-.612,-.961,.836),(.086,.018,.086), soda, 24, 14)
tube("Outlet",(-.612,-.974,.836),(-.612,-.989,.836),.057,copper,.003,24)
tube("Orifice",(-.612,-.99,.836),(-.612,-.993,.836),.035,gasket,0,24)

# A reproducible studio view in the editable project.
def light_source(name, position, energy, size, color):
    data = bpy.data.lights.new(name, type="AREA")
    data.energy = energy
    data.shape = 'DISK'
    data.size = size
    data.color = color
    light = bpy.data.objects.new(name, data)
    scene.collection.objects.link(light)
    light.location = position
    light.rotation_euler = (Vector((0,0,1))-light.location).to_track_quat("-Z", "Y").to_euler()


light_source("Softbox", (-3.3,-4,5.7), 345, 4.3, (1,.93,.80))
light_source("Cool rim", (3,1,4.3), 300, 3.1, (.68,.88,1))
cam_data = bpy.data.cameras.new("Mochi portrait")
cam = bpy.data.objects.new("Camera", cam_data)
scene.collection.objects.link(cam)
cam.location = (-2.55,-5.3,2.22)
cam.rotation_euler=(Vector((0,0,1.12))-cam.location).to_track_quat("-Z","Y").to_euler()
cam.data.lens = 57
scene.camera = cam
scene.render.filepath = "//mochi.png"
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
            area.spaces.active.shading.color_type = "MATERIAL"
            area.spaces.active.overlay.show_overlays = False
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "Mochi.blend"))

runtime = []
for name, elements in parts.items():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in elements:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = elements[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    mesh = bpy.context.object
    mesh.name = name
    mesh.data.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    scene.cursor.location = origins[name]
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    runtime.append(mesh)


def bake_occlusion(objects):
    """Tint tight creases once at export. No texture lookups or SSAO on mobile."""
    world = []
    faces = []
    for obj in objects:
        offset = len(world)
        world.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend([i + offset for i in p.vertices] for p in obj.data.polygons)
    tree = BVHTree.FromPolygons(world, faces)
    # Cosine-weighted golden spiral over the surface hemisphere.
    rays = []
    for i in range(40):
        r = math.sqrt((i + .5) / 40)
        a = i * 2.39996323
        rays.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r*r))))
    for obj in objects:
        mesh = obj.data
        colors = mesh.color_attributes.new(name="Occlusion", type="BYTE_COLOR", domain="POINT")
        mesh.color_attributes.active_color = colors
        adjacent = [[] for _ in mesh.vertices]
        for edge in mesh.edges:
            a, b = edge.vertices
            adjacent[a].append(b)
            adjacent[b].append(a)
        values = []
        for vertex in mesh.vertices:
            n = (obj.matrix_world.to_3x3() @ vertex.normal).normalized()
            orient = n.to_track_quat('Z', 'Y')
            origin = (obj.matrix_world @ vertex.co) + .0035 * n
            obscured = 0.0
            for ray in rays:
                distance = tree.ray_cast(origin, orient @ ray, .225)[3]
                if distance is not None:
                    obscured += 1 - distance / .225
            values.append(min(.83, obscured / len(rays)))
        # Avoid individual samples appearing as tiny dots on smooth enamel.
        for i, links in enumerate(adjacent):
            d = .68 * values[i] + .32 * sum(values[j] for j in links) / max(1, len(links))
            colors.data[i].color = (1 - d * .78, 1 - d * .69, 1 - d * .50, 1)


bake_occlusion(runtime)
bpy.ops.object.select_all(action="DESELECT")
for obj in runtime:
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(ASSETS / "mochi.glb"), export_format="GLB",
                           use_selection=True, export_yup=True, export_texcoords=False,
                           export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                           export_animations=False, export_cameras=False, export_lights=False)
print("Mochi complete", len(runtime), "animated parts")
