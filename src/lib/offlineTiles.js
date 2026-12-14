esp.define("lib/offlineTiles.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.offlineTileLayer = offlineTileLayer;
function offlineTileLayer(L, opts = {}) {
  const Layer = L.GridLayer.extend({
    createTile(coords) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 256;
      const ctx = tile.getContext('2d');
      ctx.fillStyle = '#eef2f5';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(15,23,42,0.08)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(256, i);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(15,23,42,0.14)';
      ctx.strokeRect(20, 30, 90, 50);
      ctx.strokeRect(140, 120, 80, 60);
      ctx.beginPath();
      ctx.moveTo(0, 200);
      ctx.lineTo(80, 150);
      ctx.lineTo(170, 180);
      ctx.lineTo(256, 110);
      ctx.stroke();
      return tile;
    }
  });
  return new Layer(opts);
}
});
