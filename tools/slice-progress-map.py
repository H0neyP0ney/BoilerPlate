# Carte de progression (ProgressMapScreen) : fabrique les assets PROVISOIRES de games/xiao-swarm/public/assets/ui/map/
# à partir des maquettes art-src/progress_map.png (portrait, 1024 x 1536 : boutons, flèche, cadenas)
# et art-src/progress_map_landscape.png (paysage, 1672 x 941 : fond, nœuds).
#
# **N'écrase jamais un fichier déjà présent** : pour remplacer un asset provisoire par le vrai, il suffit de déposer le vrai fichier
# sous le même nom (voir docs/CARTE_PROGRESSION.md). `--force` réécrit tout (retour aux provisoires) ; `--force nom` un seul fichier.
#
#   python tools/slice-progress-map.py              # crée les fichiers manquants
#   python tools/slice-progress-map.py --force      # recrée tous les provisoires
#
# Fichiers (tous listés dans docs/ASSETS_PROCEDURAUX.md tant qu'ils sont provisoires) :
#   bg.webp                         fond (paysage, sans chemin ni nœuds ; ici : maquette dont la zone du chemin est recouverte par le miroir de sa gauche)
#   node_<1-10>_<done|current|locked>.png   visuel de chaque nœud par état (10 = boss) ; provisoire : la même découpe, verrouillé = gris + cadenas
#   arrow.png                       flèche jaune au-dessus du nœud en cours
#   btn_back.png, coin_panel.png, btn_shop.png, btn_upgrades.png   boutons (pastille rouge, libellés et chiffre effacés)
import os
import sys
from collections import deque
from PIL import Image, ImageFilter, ImageDraw, ImageFont, ImageOps

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'games/xiao-swarm/art-src/progress_map.png')
SRC_LANDSCAPE = os.path.join(ROOT, 'games/xiao-swarm/art-src/progress_map_landscape.png')
OUT = os.path.join(ROOT, 'games/xiao-swarm/public/assets/ui/map')
STATES = ('done', 'current', 'locked')

# Boutons de la maquette paysage effacés du fond : (boîte, façon de la remplir, fondu)
#   ('rows', x)       chaque ligne prend la couleur du pixel de la colonne x (ciel uni : le dégradé de l'espace est vertical)
#   ('clone', dx, dy) tampon : copie du décor décalé de (dx, dy)
LANDSCAPE_PATCHES = [
    ((0, 0, 186, 134), ('rows', 196), 8),                # Back
    ((1340, 0, 1672, 104), ('rows', 1330), 8),           # panneau de pièces
    ((14, 696, 252, 941), ('clone', 0, -240), 24),       # Boutique
    ((1444, 696, 1672, 941), ('clone', 0, -240), 24),    # Upgrades
]
# Zone du chemin effacée du fond provisoire (colonnes, recouvertes par le miroir de leur gauche)
CENTER_X0, CENTER_X1 = 680, 1080

# Nœuds 1 à 10 (boss) de la maquette paysage : boîte de découpe et centre du socle (px de la maquette)
# (le centre du socle dans la boîte = `anchor` du nœud dans data/progressMap.ts)
LAND_NODES = [
    ((772, 742, 908, 890), (838, 840)),   # 1 (drapeau)
    ((716, 638, 824, 714), (770, 675)),   # 2
    ((896, 552, 1032, 692), (965, 650)),  # 3 (œuf)
    ((688, 478, 822, 614), (755, 575)),   # 4 (canon)
    ((908, 463, 1017, 540), (962, 500)),  # 5
    ((726, 362, 857, 490), (792, 455)),   # 6 (alien)
    ((876, 282, 997, 414), (937, 382)),   # 7 (capsule)
    ((688, 256, 798, 337), (743, 296)),   # 8 (peint verrouillé)
    ((818, 162, 937, 262), (877, 228)),   # 9 (portail)
    ((738, 8, 937, 152), (838, 95)),      # 10 : BOSS
]

# Barre de navigation (maquette portrait avec la barre en bas) : boîtes des icônes des 5 onglets
SRC_NAVBAR = os.path.join(ROOT, 'games/xiao-swarm/art-src/progress_map_navbar.png')
# boîte de l'icône et couleur du panneau derrière elle (seule cette couleur est rendue transparente)
NAV_ICONS = {
    'armory': ((60, 1372, 174, 1451), 'panel'),
    'upgrades': ((244, 1366, 342, 1447), 'panel'),
    'progress': ((436, 1354, 586, 1453), 'panel'),
    'multi': ((683, 1369, 777, 1451), 'panel'),
    'outfit': ((866, 1371, 972, 1447), 'panel'),
}

DARK = 40  # un pixel dont la composante max est sous ce seuil est un contour noir : le détourage s'y arrête
FORCE_ALL = '--force' in sys.argv and len(sys.argv) == 2
FORCE_ONE = set(sys.argv[2:]) if '--force' in sys.argv else set()
written = []
kept = []


def save(im, name, **kw):
    """Écrit `name` dans OUT seulement s'il n'existe pas (un vrai asset déposé n'est jamais écrasé), sauf --force."""
    path = os.path.join(OUT, name)
    if os.path.exists(path) and not FORCE_ALL and name not in FORCE_ONE:
        kept.append(name)
        return
    im.save(path, **kw)
    written.append(name)


def crop_cut(im, box, bright=256):
    """Rogne `box` et rend transparent le fond relié aux bords (remplissage arrêté par le contour noir de l'objet, ou par une lueur > `bright`)."""
    c = im.crop(box).convert('RGBA')
    w, h = c.size
    px = c.load()
    seen = [[False] * h for _ in range(w)]
    q = deque()
    for x in range(w):
        q.append((x, 0)); q.append((x, h - 1))
    for y in range(h):
        q.append((0, y)); q.append((w - 1, y))
    while q:
        x, y = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h or seen[x][y]:
            continue
        seen[x][y] = True
        r, g, b, a = px[x, y]
        if max(r, g, b) < DARK or max(r, g, b) > bright:
            continue
        px[x, y] = (r, g, b, 0)
        q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    return c


def octagon_cut(im, box, corner):
    """Rogne `box` et garde un octogone (coins coupés de `corner` px), bord antialiasé : cadres d'onglet dont le contour n'est pas fermé."""
    c = im.crop(box).convert('RGBA')
    w, h = c.size
    k = 4
    m = Image.new('L', (w * k, h * k), 0)
    cc = corner * k
    W, H = w * k - 1, h * k - 1
    ImageDraw.Draw(m).polygon([(cc, 0), (W - cc, 0), (W, cc), (W, H - cc), (W - cc, H), (cc, H), (0, H - cc), (0, cc)], fill=255)
    c.putalpha(m.resize((w, h), Image.LANCZOS))
    return c


def color_cut(im, box, bg, tol=58):
    """Rogne `box` et rend transparent le fond relié aux bords dont la couleur est proche de celle du panneau (lue sur les bords)."""
    c = im.crop(box).convert('RGBA')
    w, h = c.size
    px = c.load()
    seen = [[False] * h for _ in range(w)]
    q = deque()
    for x in range(w):
        q.append((x, 0, px[x, 0])); q.append((x, h - 1, px[x, h - 1]))
    for y in range(h):
        q.append((0, y, px[0, y])); q.append((w - 1, y, px[w - 1, y]))
    while q:
        x, y, ref = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h or seen[x][y]:
            continue
        r, g, b, a = px[x, y]
        if abs(r - ref[0]) + abs(g - ref[1]) + abs(b - ref[2]) > tol or max(r, g, b) < DARK:
            continue
        seen[x][y] = True
        px[x, y] = (r, g, b, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            q.append((nx, ny, (r, g, b)))  # référence = voisin : suit le dégradé du panneau, s'arrête sur un saut de couleur
    return c


def fill_rows(im, x0, x1, y0, y1, left, right):
    """Efface une zone (texte) en remplissant chaque ligne par le dégradé entre les pixels des colonnes `left` et `right`."""
    px = im.load()
    for y in range(y0, y1 + 1):
        a = px[left, y]
        b = px[right, y]
        for x in range(x0, x1 + 1):
            t = (x - left) / (right - left)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(len(a)))


def mirror_patch(im, cx, cy, r, axis_x):
    """Remplace un disque (pastille de notification) par les pixels symétriques autour de la verticale `axis_x`."""
    px = im.load()
    for y in range(cy - r, cy + r + 1):
        for x in range(cx - r, cx + r + 1):
            if (x - cx) ** 2 + (y - cy) ** 2 <= r * r:
                px[x, y] = px[round(2 * axis_x - x), y]


def mirror_region(im, x0, x1, feather):
    """Remplace les colonnes [x0, x1[ par leur symétrique autour de x0 ; fondu de `feather` px sur le bord droit."""
    px = im.load()
    for x in range(x0, x1):
        sx = 2 * x0 - x - 1
        t = min(1.0, (x1 - x) / feather)
        for y in range(im.height):
            a = px[x, y]
            b = px[sx, y]
            px[x, y] = tuple(round(a[k] + (b[k] - a[k]) * t) for k in range(3))


def clean_bg(src, patches):
    """Copie de `src` dont chaque boîte de `patches` est remplie (lignes unies ou tampon), bords adoucis."""
    bg = src.copy()
    for (x0, y0, x1, y1), how, feather in patches:
        x0, y0 = max(0, x0), max(0, y0)
        x1, y1 = min(src.width, x1), min(src.height, y1)
        if how[0] == 'clone':
            patch = src.crop((x0 + how[1], y0 + how[2], x1 + how[1], y1 + how[2]))
        else:
            patch = Image.new('RGB', (x1 - x0, y1 - y0))
            spx, ppx = src.load(), patch.load()
            for y in range(y1 - y0):
                col = spx[how[1], y0 + y]
                for x in range(x1 - x0):
                    ppx[x, y] = col
        # masque plein, adouci sur les côtés qui ne touchent pas le bord de l'image
        l = 0 if x0 == 0 else feather
        t = 0 if y0 == 0 else feather
        r = 0 if x1 == src.width else feather
        b = 0 if y1 == src.height else feather
        mask = Image.new('L', (patch.width + 2 * feather, patch.height + 2 * feather), 0)
        mask.paste(255, (feather + l - (feather if l == 0 else 0), feather + t - (feather if t == 0 else 0),
                         feather + patch.width - r + (feather if r == 0 else 0), feather + patch.height - b + (feather if b == 0 else 0)))
        mask = mask.filter(ImageFilter.GaussianBlur(feather / 3)).crop((feather, feather, feather + patch.width, feather + patch.height))
        bg.paste(patch, (x0, y0), mask)
    return bg


def locked_look(img, lock, socle, boss):
    """Version verrouillée provisoire : niveaux de gris assombris + cadenas posé sur le socle."""
    a = img.getchannel('A')
    grey = ImageOps.grayscale(img.convert('RGB')).point(lambda v: int(v * 0.62 + 18))
    out = Image.merge('RGBA', (grey, grey, grey, a))
    k = 1.1 if boss else 0.8
    lk = lock.resize((round(lock.width * k), round(lock.height * k)), Image.LANCZOS)
    out.alpha_composite(lk, (round(socle[0] - lk.width / 2), round(socle[1] - lk.height * 0.75)))
    return out


def number_on(img, text, center):
    """Écrit le numéro d'un niveau (blanc à contour sombre) sur un socle vierge."""
    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype('arialbd.ttf', 30)
    except OSError:
        font = ImageFont.load_default()
    d.text(center, text, font=font, fill=(255, 255, 255, 255), stroke_width=4, stroke_fill=(11, 20, 48, 255), anchor='mm')


def main():
    os.makedirs(OUT, exist_ok=True)
    src = Image.open(SRC).convert('RGB')
    land = Image.open(SRC_LANDSCAPE).convert('RGB')

    # --- boutons (maquette portrait, plus nette) : pastilles et textes effacés avant la découpe
    ui = src.copy()
    mirror_patch(ui, 178, 1293, 21, 117)    # pastille de la Boutique
    mirror_patch(ui, 961, 1300, 22, 907)    # pastille d'Upgrades
    fill_rows(ui, 50, 182, 1430, 1460, 46, 186)    # « BOUTIQUE »
    fill_rows(ui, 843, 974, 1433, 1462, 836, 984)  # « UPGRADES »
    fill_rows(ui, 776, 906, 14, 98, 770, 912)      # « 1250 »
    save(crop_cut(ui, (18, 4, 188, 140)), 'btn_back.png')
    save(crop_cut(ui, (668, 8, 1006, 104)), 'coin_panel.png')
    save(crop_cut(ui, (24, 1268, 210, 1484)), 'btn_shop.png')
    save(crop_cut(ui, (814, 1278, 1002, 1486)), 'btn_upgrades.png')
    save(crop_cut(src, (533, 1222, 582, 1272)), 'arrow.png')
    lock = crop_cut(src, (382, 421, 424, 472))

    # --- nœuds : un fichier par état
    plain_src = land.copy()
    fill_rows(plain_src, 946, 979, 478, 511, 942, 983)  # chiffre « 5 » du nœud 5 : socle bleu vierge
    (pb, ps) = LAND_NODES[4]
    plain = crop_cut(plain_src, pb)
    for i, (box, socle) in enumerate(LAND_NODES):
        img = crop_cut(land, box, 130 if i == 8 else 256)  # portail du 9 : sans contour, sa lueur arrête le détourage
        local = (socle[0] - box[0], socle[1] - box[1])
        if i == 7:
            # le nœud 8 est peint verrouillé : débloqué = socle bleu vierge + « 8 », calé sur le même centre de socle
            open_img = Image.new('RGBA', img.size, (0, 0, 0, 0))
            open_img.alpha_composite(plain, (local[0] - (ps[0] - pb[0]), local[1] - (ps[1] - pb[1])))
            number_on(open_img, '8', (local[0], local[1] - 6))
            save(open_img, 'node_8_done.png')
            save(open_img, 'node_8_current.png')
            save(img, 'node_8_locked.png')
            continue
        save(img, f'node_{i + 1}_done.png')
        save(img, f'node_{i + 1}_current.png')
        save(locked_look(img, lock, local, i == 9), f'node_{i + 1}_locked.png')

    # --- barre de navigation du bas (maquette art-src/progress_map_navbar.png, 1024 x 1536) : cadres vides (icône et libellé effacés) et icônes
    nav = Image.open(SRC_NAVBAR).convert('RGB')
    frame = nav.copy()
    fill_rows(frame, 35, 167, 1362, 1490, 33, 169)       # intérieur bleu de l'onglet Armory
    save(octagon_cut(frame, (9, 1345, 195, 1516), 42), 'nav_frame.png')
    active = nav.copy()
    fill_rows(active, 415, 607, 1352, 1494, 413, 609)    # intérieur orange de l'onglet Progress
    save(octagon_cut(active, (382, 1315, 638, 1531), 52), 'nav_frame_active.png')
    for name, (box, bg) in NAV_ICONS.items():
        save(color_cut(nav, box, bg), f'nav_icon_{name}.png')

    # --- fond : maquette paysage, boutons effacés, zone du chemin recouverte par le miroir de sa gauche
    bg = clean_bg(land, LANDSCAPE_PATCHES)
    mirror_region(bg, CENTER_X0, CENTER_X1, 40)
    save(bg, 'bg.webp', format='WEBP', quality=86, method=6)

    print(f'écrits : {len(written)}  ' + ' '.join(written))
    if kept:
        print(f'gardés (déjà présents, --force pour les refaire) : {len(kept)}  ' + ' '.join(kept))


if __name__ == '__main__':
    main()
