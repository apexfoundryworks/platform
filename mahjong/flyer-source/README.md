# Flyer source

`flyer.html` is the source for `../flyer.pdf` (US Letter, front and back). `phone.jpg` is the app screenshot on the front, and the QR code is `../qr.png`.

## Rebuild the QR code

```bash
swift make_qr.swift "https://apexfoundryworks.com/mahjong/" ../qr.png
```

## Rebuild the PDF

From this folder, with Google Chrome installed:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --no-pdf-header-footer --virtual-time-budget=8000 --print-to-pdf="$PWD/../flyer.pdf" "file://$PWD/flyer.html"
```

Scan the printed QR with an iPhone camera before handing flyers out.
