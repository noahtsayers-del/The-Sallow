# Assets

External PNG sprite files for Fifty Winters. Keep this folder next to `Fifty_Winters.html`
and serve the game over http (opening the file directly blocks image loading in some browsers).

## Sprite sheet format

- Cell: 92 × 144 px, transparent background.
- Sheet: 5 columns × 3 rows = 460 × 432 px.
- Columns: walk0, walk1, walk2, walk3, idle.
- Rows: 0 = facing down, 1 = facing left, 2 = facing up.
- Facing right is the left row, mirrored by the game.
- Feet anchor inside every cell: x = 46, y = 138.
- No trimming, no scaling, no padding between cells.
- Keep the art's own shading. The game does not relight PNG sprites.

## Folders

    characters/    complete character sheets (first milestone)
    layers/body/   base body and anatomy (later)
    layers/legs/   trousers (later)
    layers/boots/  footwear (later)
    layers/shirt/  shirts (later)
    layers/top/    jackets and coats (later)
    layers/hair/   hairstyles (later)
    layers/head/   headwear (later)
    layers/face/   eyes, nose, mouth (later)
    layers/detail/ scars, dirt, facial hair (later)
    layers/scarf/  scarf (later)
    layers/pack/   pack and equipment (later)

## Naming

    characters/<id>/<pose>.png        e.g. characters/player_01/normal.png
    layers/<group>/<group>_<id>_<pose>.png   e.g. layers/top/top_duster_normal.png

`<pose>` is `normal`, `action` or `hurt`. Only `normal` is required at first.

## Checking

Open the browser console and run `FW_ASSETS.status()`. It lists loaded sheets and missing
files. Rendering mode stays `code` until a complete sheet is present.
