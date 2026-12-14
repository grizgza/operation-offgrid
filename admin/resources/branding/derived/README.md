# Faithful derivatives and limitations

The web-ready dark and light full lockups are exact byte-for-byte copies in `admin/public/branding/operation-offgrid-dark-full.png` and `operation-offgrid-light-full.png`.

The source PNGs are flattened RGB images with opaque topographic backgrounds. No transparency or vector data is present. RB.1 therefore does not remove the background or crop/recompose the compass for square icons: doing so would alter the supplied composition and the emblem's surrounding contour/frame treatment. A compact header may use the full image with CSS `object-fit: contain` and a constrained height; do not crop the source. Favicon, Apple touch and square web icons remain pending a separately approved faithful emblem export (preferably supplied as vector/transparent art). All generated files must be checked against source and recorded with SHA-256, dimensions and derivation method. No image-generation or redraw was used.
