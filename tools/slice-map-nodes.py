# Carte de progression : découpe la planche des pastilles (art-src/progress_map_nodes.png, 1536 x 1024, fond NOIR sans transparence)
# en games/xiao-swarm/public/assets/ui/map/node_<n>_<done|current|locked>.png, et affiche l'accroche (`anchor`) de chaque nœud
# à reporter dans MAP_NODES de games/xiao-swarm/src/data/progressMap.ts. Écrase les fichiers (ce sont les vrais assets).
#
#   python tools/slice-map-nodes.py
#
# Détourage : le contour noir des pastilles touche le fond noir, on ne peut pas les séparer à la couleur. Silhouette = pixels clairs,
# trou du contour comblé (fermeture), puis élargie de l'épaisseur du contour (OUTLINE) ; bord adouci. Les lueurs (état « en cours »)
# gardent leur dégradé : alpha = luminosité dans leur frange sombre.
#
# Planche : ligne 1 = socle vierge (fait / en cours / verrouillé), ligne 2 = socle numéroté « 1 », ligne 3 = nœuds 9, 7, 6,
# ligne 4 = nœuds 4 et 3, ligne 5 = pointillés (non utilisés : tracés par le code). Le boss (10) n'est pas sur la planche.
# Socles vierges : nœuds 2, 5 et 8, numéro écrit par ce script (police Arial Black, comme le « 1 » de la planche).
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'games/xiao-swarm/art-src/progress_map_nodes.png')
OUT = os.path.join(ROOT, 'games/xiao-swarm/public/assets/ui/map')
STATES = ('done', 'current', 'locked')

BRIGHT = 34     # composante max au-dessus : pixel de l'objet (ou de sa lueur)
CLOSE = 6       # rayon de fermeture : comble le contour noir entre la lueur et le socle
OUTLINE = 5     # épaisseur du contour noir rendu à l'objet (px)
MARGIN = 4      # marge transparente autour de chaque image

# Lignes de la planche (bornes en y), colonnes (bornes en x, une case par état : fait / en cours / verrouillé) et nœud de chaque trio
ROWS = [
    ((190, 340), [(480, 670), (670, 865), (865, 1060)], [1]),  # avant les socles vierges : leur numéro se cale sur celui du « 1 »
    ((40, 190), [(480, 670), (670, 865), (865, 1060)], ['blank']),
    ((340, 560), [(50, 225), (225, 395), (395, 560), (560, 702), (702, 836), (836, 975), (975, 1145), (1145, 1318), (1318, 1490)], [9, 7, 6]),
    ((560, 800), [(40, 236), (236, 415), (415, 600), (960, 1143), (1143, 1315), (1315, 1500)], [4, 3]),
]
BLANK_NODES = [2, 5, 8]

# Socles recolorés (états fait / en cours) : pixels de teinte comprise entre `hue_from` et `hue_to` (degrés), sous `y_from` (fraction
# de la hauteur, pour épargner l'icône posée dessus), ramenés à la teinte `hue` (bleu des autres socles ≈ 205°).
# Niveau 3 : socle doré → bleu, l'œuf (au-dessus de y_from) garde ses couleurs.
RECOLOR = {3: [dict(y_from=0.6, hue_from=15, hue_to=65, hue=205, sat_min=0.25),  # socle et chiffre
               dict(y_from=0.54, hue_from=15, hue_to=65, hue=205, sat_min=0.5),   # liseré orangé sous l'œuf
               dict(y_from=0.49, hue_from=15, hue_to=50, hue=205, sat_min=0.8),   # même liseré, plus haut sur l'état « en cours » (cadre agrandi par la lueur)
               dict(y_from=0.42, hue_from=38, hue_to=65, hue=205, sat_min=0.55)]}  # bord haut du socle, jaune vif (l'œuf est orangé : épargné)


def dilate(mask, r):
    return np.array(Image.fromarray(mask.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(2 * r + 1))) > 0


def erode(mask, r):
    return np.array(Image.fromarray(mask.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(2 * r + 1))) > 0


def components(mask):
    """Boîtes (x0, y0, x1, y1) des composantes connexes (4-voisinage) d'un masque."""
    h, w = mask.shape
    seen = np.zeros_like(mask)
    boxes = []
    ys, xs = np.nonzero(mask)
    for sy, sx in zip(ys, xs):
        if seen[sy, sx]:
            continue
        q = deque([(sy, sx)])
        seen[sy, sx] = True
        x0 = x1 = sx
        y0 = y1 = sy
        n = 0
        while q:
            y, x = q.popleft()
            n += 1
            x0, x1, y0, y1 = min(x0, x), max(x1, x), min(y0, y), max(y1, y)
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        if n > 400:
            boxes.append((x0, y0, x1 + 1, y1 + 1))
    return boxes


def main():
    raw = Image.open(SRC)
    has_alpha = raw.mode == 'RGBA' and np.array(raw)[:, :, 3].min() < 16
    if has_alpha:
        # planche avec une vraie transparence : utilisée telle quelle (objet = alpha franc)
        full = raw.convert('RGBA')
        solid = np.array(full)[:, :, 3] > 40
    else:
        # planche sur fond noir : silhouette reconstruite (voir l'en-tête)
        rgb = np.array(raw.convert('RGB')).astype(np.float32)
        lum = rgb.max(axis=2)
        bright = lum > BRIGHT
        solid = dilate(erode(dilate(bright, CLOSE), CLOSE), OUTLINE)  # fermeture puis contour
        # alpha : opaque dans la silhouette ; frange (lueur qui s'éteint) : alpha = luminosité
        alpha = np.where(solid, 255.0, np.clip(lum * 4, 0, 255))
        alpha = np.array(Image.fromarray(alpha.astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))).astype(np.float32)
        alpha = np.where(solid, np.maximum(alpha, 255 * erode(solid, 1)), alpha)
        full = Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), 'RGBA')
    print('planche :', 'transparence utilisée telle quelle' if has_alpha else 'fond noir, silhouette reconstruite')

    anchors = {}
    for (ry0, ry1), cols, nodes in ROWS:
        row = []
        for (cx0, cx1) in cols:
            # case : objet = silhouette dans la case ; ce qui dépasse de la case (lueur d'un voisin) est rendu transparent
            ys, xs = np.nonzero(solid[ry0:ry1, cx0:cx1])
            arr = np.array(full).copy()
            keep = np.zeros(solid.shape, bool)
            keep[ry0:ry1, cx0:cx1] = True
            arr[~keep, 3] = 0
            row.append(((cx0 + xs.min(), ry0 + ys.min(), cx0 + xs.max() + 1, ry0 + ys.max() + 1), Image.fromarray(arr, 'RGBA')))
        for k, node in enumerate(nodes):
            cells = [b for b, _ in row[3 * k: 3 * k + 3]]
            sheets = [im for _, im in row[3 * k: 3 * k + 3]]
            # cadre commun aux trois états (même taille, même accroche) : la plus grande boîte, centrée sur chaque objet
            cw = max(b[2] - b[0] for b in cells) + 2 * MARGIN
            ch = max(b[3] - b[1] for b in cells) + 2 * MARGIN
            imgs = []
            for b, sheet in zip(cells, sheets):
                cx, by = (b[0] + b[2]) // 2, b[3]  # centré en x, calé en bas (le socle)
                imgs.append(sheet.crop((cx - cw // 2, by + MARGIN - ch, cx - cw // 2 + cw, by + MARGIN)))
            # accroche : centre du chiffre (= centre du socle) sur l'état « en cours », pixels quasi blancs du bas de l'image
            # (état « fait » : sans lueur ; bande centrale en x : sans la coche ; socles : sous le tiers haut, nœuds à icône : sous l'icône)
            cur = np.array(imgs[0]).astype(int)
            white = (cur[:, :, 0] > 225) & (cur[:, :, 1] > 225) & (cur[:, :, 2] > 225) & (cur[:, :, 3] > 200)
            white[: int(ch * (0.2 if node in ('blank', 1) else 0.5)), :] = False
            white[:, : int(cw * 0.36)] = False
            white[:, int(cw * 0.64):] = False
            ys, xs = np.nonzero(white)
            if len(xs):
                ax, ay = xs.mean() / cw, ys.mean() / ch
            if node == 'blank' and 1 in anchors:  # socle vierge : même socle que le « 1 », même accroche (le « 1 » est sur l'ovale)
                ax, ay = anchors[1][0], anchors[1][1] * anchors[1][3] / ch
            elif not len(xs):
                ax, ay = 0.5, 0.42
            targets = BLANK_NODES if node == 'blank' else [node]
            for n in targets:
                for st, im in zip(STATES, imgs):
                    out = im.copy()
                    if node == 'blank':
                        draw_number(out, str(n), (ax * cw, ay * ch), st == 'locked')
                    if n in RECOLOR and st != 'locked':
                        for rule in RECOLOR[n]:
                            out = recolor(out, **rule)
                    out.save(os.path.join(OUT, f'node_{n}_{st}.png'))
                anchors[n] = (round(ax, 3), round(ay, 3), cw, ch)
    print('accroches (anchor x, y ; taille) à reporter dans MAP_NODES :')
    for n in sorted(anchors):
        ax, ay, cw, ch = anchors[n]
        print(f'  nœud {n}: anchor {{ x: {ax}, y: {ay} }}  ({cw} x {ch})')


def recolor(im, y_from, hue_from, hue_to, hue, sat_min):
    """Change la teinte des pixels dorés / orangés du bas de l'image (socle) en `hue`, luminosité et saturation gardées."""
    a = np.array(im.getchannel('A'))
    hsv = np.array(im.convert('RGB').convert('HSV')).astype(np.int32)
    h = hsv[:, :, 0] * 360 / 255
    s = hsv[:, :, 1] / 255
    mask = (h >= hue_from) & (h <= hue_to) & (s >= sat_min)
    mask[: int(im.height * y_from), :] = False
    hsv[:, :, 0] = np.where(mask, round(hue * 255 / 360), hsv[:, :, 0])
    out = Image.fromarray(hsv.astype(np.uint8), 'HSV').convert('RGB')
    out.putalpha(Image.fromarray(a))
    return out


def draw_number(im, text, center, locked):
    """Numéro blanc à contour sombre sur l'ovale d'un socle vierge (verrouillé : sous le cadenas, gris clair)."""
    d = ImageDraw.Draw(im)
    try:
        font = ImageFont.truetype('ariblk.ttf', 40)
    except OSError:
        font = ImageFont.truetype('arialbd.ttf', 42)
    fill = (215, 215, 215, 255) if locked else (255, 255, 255, 255)
    y = center[1] - (8 if locked else 0)
    d.text((center[0], y), text, font=font, fill=fill, stroke_width=4, stroke_fill=(8, 12, 30, 255), anchor='mm')


if __name__ == '__main__':
    main()
