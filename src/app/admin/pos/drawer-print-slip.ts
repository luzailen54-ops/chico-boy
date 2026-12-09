export const drawerPrintSlip = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Apertura de cajón</title>
  <style>
    @page { size: auto; margin: 0; }
    body { margin: 0; padding: 2mm; color: black; background: white; }
    p { margin: 0; font: 13px Arial, sans-serif; }
    .line { color: black; font: 9px monospace; line-height: 1; }
    @media print { .screen-only { display: none; } }
  </style>
</head>
<body>
  <p class="screen-only">Selecciona la 2Connect en el diálogo de impresión.</p>
  <div class="line" aria-label="Marca de apertura">---</div>
</body>
</html>`;
