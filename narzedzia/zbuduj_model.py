"""Buduje model/lazik.glb i model/czesci.json z repozytorium erc-rover.

Użycie: python narzedzia/zbuduj_model.py <katalog erc-rover>
Wymaga pakietów cadquery, trimesh i numpy.
"""
import base64, io, json, os, re, sys
import numpy as np, trimesh

ZRODLO = os.path.abspath(sys.argv[1])
CEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "model")
sys.path.insert(0, os.path.join(ZRODLO, "01_model_CadQuery"))
import dron

PODSYSTEM = {
    "Koła": "Napęd i koła", "Zawieszenie": "Zawieszenie", "Kadłub": "Kadłub", "Elektronika": "Zasilanie i elektronika",
    "Maszt": "Maszt i czujniki", "Manipulator": "Manipulator", "Końcówki": "Manipulator", "Próbki powierzchniowe": "Wyposażenie naukowe",
    "Zasobnik sond": "Wyposażenie naukowe", "Astro-Bio": "Wyposażenie naukowe", "Wiertnica": "Wyposażenie naukowe",
}
with open(os.path.join(ZRODLO, "03_podglad_3D", "lazik_glb.json")) as f:
    zrodlo = trimesh.load(io.BytesIO(base64.b64decode(json.load(f)["glb"])), file_type="glb", process=False)
with open(os.path.join(ZRODLO, "03_podglad_3D", "parts.json"), encoding="utf-8") as f:
    opis = json.load(f)

def symbol(id_):
    """Części kół mają na stronie sam kod pozycji i numer sztuki."""
    return re.sub(r"^(M\d+)_.*?(__\d+)?$", lambda m: m[1] + (m[2] or ""), id_)


scena, czesci = trimesh.Scene(), []
for c in opis:
    if not c["glowne"]:
        continue                       # platforma lądowania nie należy do konfiguracji jazdy
    macierz, siatka = zrodlo.graph[c["id"]]
    m = zrodlo.geometry[siatka].copy()
    m.apply_transform(macierz)
    scena.add_geometry(trimesh.Trimesh(m.vertices, m.faces, process=False), node_name=symbol(c["id"]), geom_name=symbol(c["id"]))
    czesci.append({"id": symbol(c["id"]), "p": PODSYSTEM[c["group"]], "m": c["material"], "c": c["c"]})
for nazwa, p in dron.build().items():
    for i, miejsce in enumerate(p["placements"]):
        s, nr = p["shape"].moved(miejsce), f"{nazwa}__{i + 1}"
        w, t = s.tessellate(1.0, 0.5)
        scena.add_geometry(trimesh.Trimesh(np.array([v.toTuple() for v in w], np.float32), np.array(t, np.int32), process=False), node_name=nr, geom_name=nr)
        b = s.BoundingBox().center
        czesci.append({"id": nr, "p": "Dron", "m": p["material"], "c": [round(b.x, 1), round(b.y, 1), round(b.z, 1)]})

with open(os.path.join(CEL, "lazik.glb"), "wb") as f:
    f.write(scena.export(file_type="glb"))
with open(os.path.join(CEL, "czesci.json"), "w", encoding="utf-8") as f:
    json.dump(czesci, f, ensure_ascii=False, separators=(",", ":"))
print(len(czesci), "części")
