var $ = function(id){ return document.getElementById(id); };

function kanvas(file, lebarMaks){
  return createImageBitmap(file).then(function(img){
    var s = lebarMaks ? Math.min(1, lebarMaks / img.width) : 1;
    var c = document.createElement('canvas');
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    var x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  });
}
function keBlob(c, tipe, q){
  return new Promise(function(ok){ c.toBlob(ok, tipe, q); });
}
function simpan(blob, nama){
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  a.textContent = 'Unduh ' + nama + ' (' + Math.ceil(blob.size / 1024) + ' KB)';
  if (!/zip$/.test(nama)) hasilFile.push({nama:nama, blob:blob});
  $('hasil').appendChild(a);
}
function pdf(doc, nama){
  return doc.save().then(function(b){ simpan(new Blob([b], {type:'application/pdf'}), nama); });
}
function dasar(f){ return f.name.replace(/\.[^.]+$/, ''); }
function urut(list, fn){
  return list.reduce(function(p, f){ return p.then(function(){ return fn(f); }); }, Promise.resolve());
}

/* DAFTAR ALAT: mau tambah fitur, tambah satu blok di sini */
var ALAT = [
 {nama:'Kompres gambar', ket:'Perkecil ukuran foto JPG, PNG, atau WEBP.', terima:'image/*',
  opsi:'Kualitas (kiri = paling kecil)<input id="q" type="range" min="0.2" max="0.9" step="0.1" value="0.6"/>Lebar maksimal (piksel)<input id="w" type="number" value="1920"/>',
  jalan:function(files){ return urut(files, function(f){
    return kanvas(f, +$('w').value).then(function(c){ return keBlob(c, 'image/jpeg', +$('q').value); })
      .then(function(b){ simpan(b, dasar(f) + '-kecil.jpg'); });
  });}},
 {nama:'Ubah format gambar', ket:'Ganti ke JPG, PNG, atau WEBP.', terima:'image/*',
  opsi:'Format tujuan<select id="fmt"><option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WEBP</option></select>',
  jalan:function(files){ var t = $('fmt').value; return urut(files, function(f){
    return kanvas(f).then(function(c){ return keBlob(c, 'image/' + t, 0.92); })
      .then(function(b){ simpan(b, dasar(f) + '.' + b.type.split('/')[1]); });
  });}},
 {nama:'Gambar ke PDF', ket:'Pilih beberapa foto, jadi satu PDF.', terima:'image/*', opsi:'',
  jalan:function(files){ return PDFLib.PDFDocument.create().then(function(doc){
    return urut(files, function(f){
      return kanvas(f, 2000).then(function(c){ return keBlob(c, 'image/jpeg', 0.85); })
        .then(function(b){ return b.arrayBuffer(); })
        .then(function(buf){ return doc.embedJpg(buf); })
        .then(function(g){ doc.addPage([g.width, g.height]).drawImage(g, {x:0, y:0, width:g.width, height:g.height}); });
    }).then(function(){ return pdf(doc, 'gambar.pdf'); });
  });}},
 {nama:'Gabung PDF', ket:'Pilih minimal dua PDF. Urutannya mengikuti daftar file terpilih.', terima:'application/pdf', opsi:'',
  jalan:function(files){ return PDFLib.PDFDocument.create().then(function(doc){
    return urut(files, function(f){
      return f.arrayBuffer().then(function(buf){ return PDFLib.PDFDocument.load(buf); })
        .then(function(src){ return doc.copyPages(src, src.getPageIndices()); })
        .then(function(hal){ hal.forEach(function(h){ doc.addPage(h); }); });
    }).then(function(){ return pdf(doc, 'gabungan.pdf'); });
  });}},
 {nama:'Ambil halaman PDF', ket:'Ambil sebagian halaman dari satu PDF.', terima:'application/pdf',
  opsi:'Dari halaman<input id="a" type="number" min="1" value="1"/>Sampai halaman<input id="z" type="number" min="1" value="1"/>',
  jalan:function(files){ return files[0].arrayBuffer().then(function(buf){ return PDFLib.PDFDocument.load(buf); }).then(function(src){
    var a = +$('a').value, z = +$('z').value, idx = [];
    if (a < 1 || z < a || z > src.getPageCount()) throw new Error('Nomor halaman harus antara 1 dan ' + src.getPageCount());
    for (var i = a; i <= z; i++) idx.push(i - 1);
    return PDFLib.PDFDocument.create().then(function(doc){
      return doc.copyPages(src, idx).then(function(hal){
        hal.forEach(function(h){ doc.addPage(h); });
        return pdf(doc, dasar(files[0]) + '-halaman.pdf');
      });
    });
  });}}
];

function tiapHalaman(f, fn, nama){
  return f.arrayBuffer().then(function(b){ return PDFLib.PDFDocument.load(b); })
    .then(function(d){ return Promise.resolve(fn(d)).then(function(){ return pdf(d, dasar(f) + nama); }); });
}
ALAT.push(
 {nama:'Putar PDF', ket:'Putar semua halaman.', terima:'application/pdf',
  opsi:'Putar<select id="r"><option value="90">90 derajat</option><option value="180">180 derajat</option><option value="270">270 derajat</option></select>',
  jalan:function(x){ return tiapHalaman(x[0], function(d){ d.getPages().forEach(function(p){ p.setRotation(PDFLib.degrees((p.getRotation().angle + +$('r').value) % 360)); }); }, '-putar.pdf'); }},
 {nama:'Hapus halaman PDF', ket:'Buang halaman yang tidak dipakai.', terima:'application/pdf',
  opsi:'Nomor halaman, pisahkan dengan koma<input id="h" type="text" placeholder="2,5"/>',
  jalan:function(x){ return tiapHalaman(x[0], function(d){
    var n = d.getPageCount();
    var h = Array.from(new Set($('h').value.split(',').map(Number))).sort(function(a,b){ return b-a; });
    if (h.some(function(i){ return !Number.isInteger(i) || i < 1 || i > n; }) || h.length >= n) throw new Error('Periksa nomor halaman. PDF ini punya ' + n + ' halaman dan minimal satu harus tersisa.');
    h.forEach(function(i){ d.removePage(i - 1); });
  }, '-hapus.pdf'); }},
 {nama:'Nomor halaman PDF', ket:'Tambah nomor di bawah tiap halaman tegak.', terima:'application/pdf', opsi:'',
  jalan:function(x){ return tiapHalaman(x[0], function(d){ d.getPages().forEach(function(p, i){ p.drawText(String(i + 1), {x:p.getWidth() / 2, y:20, size:12}); }); }, '-nomor.pdf'); }}
);

ALAT.push({nama:'PDF ke JPG', ket:'Ubah tiap halaman PDF jadi gambar JPG.', terima:'application/pdf', opsi:'',
  jalan:function(x){
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    return x[0].arrayBuffer().then(function(b){ return pdfjsLib.getDocument({data:b}).promise; }).then(function(d){
      var no = Array.from({length:d.numPages}, function(_, i){ return i + 1; });
      return urut(no, function(n){ return d.getPage(n).then(function(p){
        var v = p.getViewport({scale:2}), c = document.createElement('canvas');
        c.width = v.width; c.height = v.height;
        return p.render({canvasContext:c.getContext('2d'), viewport:v}).promise
          .then(function(){ return keBlob(c, 'image/jpeg', 0.9); })
          .then(function(j){ simpan(j, dasar(x[0]) + '-' + n + '.jpg'); });
      }); });
    });
  }});

/* KONVERTER: semua diproses di browser */
var LIB = {};
function muat(url){
  if (!LIB[url]) LIB[url] = new Promise(function(ok, gagal){
    var s = document.createElement('script'); s.src = url; s.onload = ok;
    s.onerror = function(){ delete LIB[url]; s.remove(); gagal(new Error('Gagal memuat pustaka, cek internet.')); };
    document.body.appendChild(s);
  });
  return LIB[url];
}
var CDN = 'https://cdn.jsdelivr.net/npm/';
var ZIPLIB = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
var KAT = {Gambar:[], Dokumen:[], Data:[], Audio:[], Arsip:[]}, TUJUAN = {};
function daftarkan(kat, dari, ke){ dari.split(' ').forEach(function(d){ KAT[kat].push(d); TUJUAN[d] = ke.split(' ').filter(function(k){ return k !== d; }); }); }
daftarkan('Gambar', 'JPG JPEG JFIF JFI PNG WEBP BMP GIF AVIF HEIC HEIF SVG TIF TIFF ICO', 'JPG JPEG PNG WEBP BMP GIF TIFF ICO PDF');
daftarkan('Dokumen', 'PDF', 'JPG PNG WEBP TXT');
daftarkan('Dokumen', 'DOCX', 'TXT HTML');
daftarkan('Dokumen', 'PPTX EPUB HTML', 'TXT');
daftarkan('Dokumen', 'TXT', 'PDF');
daftarkan('Dokumen', 'MD', 'HTML');
daftarkan('Data', 'XLSX XLS ODS CSV TSV JSON', 'CSV TSV JSON HTML XLSX ODS');
daftarkan('Audio', 'MP3 WAV OGG M4A AAC FLAC', 'MP3 WAV');
daftarkan('Arsip', 'ZIP TAR GZ TGZ', 'EKSTRAK');
function jenis(f){ return f.name.split('.').pop().toUpperCase(); }
function teksKe(isi, nama){ simpan(new Blob([isi], {type:'text/plain;charset=utf-8'}), nama); }

function bmp(c){
  var w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
  var baris = Math.ceil(w * 3 / 4) * 4, buf = new Uint8Array(54 + baris * h), v = new DataView(buf.buffer);
  buf[0] = 66; buf[1] = 77; v.setUint32(2, buf.length, true); v.setUint32(10, 54, true); v.setUint32(14, 40, true);
  v.setInt32(18, w, true); v.setInt32(22, h, true); v.setUint16(26, 1, true); v.setUint16(28, 24, true);
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var i = (y * w + x) * 4, o = 54 + (h - 1 - y) * baris + x * 3;
    buf[o] = d[i + 2]; buf[o + 1] = d[i + 1]; buf[o + 2] = d[i];
  }
  return new Blob([buf], {type:'image/bmp'});
}
async function bacaGambar(f){
  var j = jenis(f);
  if (j === 'HEIC' || j === 'HEIF') {
    await muat(CDN + 'heic2any@0.0.4/dist/heic2any.min.js');
    var h = await heic2any({blob:f, toType:'image/png'});
    return kanvas(Array.isArray(h) ? h[0] : h);
  }
  var c = document.createElement('canvas');
  if (j === 'TIF' || j === 'TIFF') {
    await muat(CDN + 'utif@3.1.0/UTIF.js');
    var buf = await f.arrayBuffer(), hal = UTIF.decode(buf)[0];
    UTIF.decodeImage(buf, hal);
    c.width = hal.width; c.height = hal.height;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(hal).buffer), hal.width, hal.height), 0, 0);
    return c;
  }
  if (j === 'SVG') {
    var img = new Image(); img.src = URL.createObjectURL(new Blob([await f.text()], {type:'image/svg+xml'}));
    await img.decode();
    c.width = img.naturalWidth || 1024; c.height = img.naturalHeight || 1024;
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  return kanvas(f);
}
async function tulisGambar(c, ke, nama){
  var out = nama + '.' + ke.toLowerCase();
  if (ke === 'BMP') return simpan(bmp(c), out);
  if (ke === 'TIFF') {
    await muat(CDN + 'utif@3.1.0/UTIF.js');
    return simpan(new Blob([UTIF.encodeImage(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height)]), out);
  }
  if (ke === 'GIF') {
    var g = await import(CDN + 'gifenc@1.0.3/+esm'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    var enc = g.GIFEncoder(), pal = g.quantize(d, 256);
    enc.writeFrame(g.applyPalette(d, pal), c.width, c.height, {palette:pal}); enc.finish();
    return simpan(new Blob([enc.bytes()], {type:'image/gif'}), out);
  }
  if (ke === 'ICO') {
    var s = Math.min(1, 256 / Math.max(c.width, c.height)), k = document.createElement('canvas');
    k.width = Math.max(1, Math.round(c.width * s)); k.height = Math.max(1, Math.round(c.height * s));
    k.getContext('2d').drawImage(c, 0, 0, k.width, k.height);
    var png = await keBlob(k, 'image/png'), head = new DataView(new ArrayBuffer(22));
    head.setUint16(2, 1, true); head.setUint16(4, 1, true); head.setUint8(6, k.width % 256); head.setUint8(7, k.height % 256);
    head.setUint16(10, 1, true); head.setUint16(12, 32, true); head.setUint32(14, png.size, true); head.setUint32(18, 22, true);
    return simpan(new Blob([head.buffer, png], {type:'image/x-icon'}), out);
  }
  if (ke === 'PDF') {
    var doc = await PDFLib.PDFDocument.create(), jpg = await keBlob(c, 'image/jpeg', 0.92);
    var im = await doc.embedJpg(await jpg.arrayBuffer());
    doc.addPage([im.width, im.height]).drawImage(im, {x:0, y:0, width:im.width, height:im.height});
    return pdf(doc, out);
  }
  var tipe = ke === 'PNG' ? 'png' : ke === 'WEBP' ? 'webp' : 'jpeg';
  simpan(await keBlob(c, 'image/' + tipe, 0.92), out);
}
async function teksKePdf(f){
  var d = await PDFLib.PDFDocument.create(), font = await d.embedFont(PDFLib.StandardFonts.Helvetica);
  var boleh = new Set(font.getCharacterSet()), baris = [];
  (await f.text()).replace(/\t/g, '    ').split(/\r?\n/).forEach(function(t){
    var x = '';
    Array.from(t).forEach(function(h){
      if (!boleh.has(h.codePointAt(0))) h = '?';
      if (font.widthOfTextAtSize(x + h, 11) > 495) {
        var i = x.lastIndexOf(' ');
        if (i > 0) { baris.push(x.slice(0, i)); x = x.slice(i + 1); } else { baris.push(x); x = ''; }
      }
      x += h;
    });
    baris.push(x);
  });
  var p, y = 0;
  baris.forEach(function(t){
    if (y < 50) { p = d.addPage([595, 842]); y = 792; }
    p.drawText(t, {x:50, y:y, size:11, font:font}); y -= 15;
  });
  return pdf(d, dasar(f) + '.pdf');
}
function polos(h){ return new DOMParser().parseFromString(h, 'text/html').body.textContent; }
async function audio(f, ke){
  var ac = new AudioContext({sampleRate:44100}), a;
  try { a = await ac.decodeAudioData(await f.arrayBuffer()); }
  catch (e) { throw new Error('Browser ini tidak bisa membaca ' + f.name); }
  finally { ac.close(); }
  var ch = Math.min(2, a.numberOfChannels), n = a.length;
  var pcm = [0, 1].slice(0, ch).map(function(i){
    var s = a.getChannelData(i), o = new Int16Array(n);
    for (var k = 0; k < n; k++) o[k] = Math.max(-1, Math.min(1, s[k])) * 32767;
    return o;
  });
  if (ke === 'MP3') {
    await muat(CDN + 'lamejs@1.2.1/lame.min.js');
    var enc = new lamejs.Mp3Encoder(ch, a.sampleRate, 192), bagian = [];
    for (var i = 0; i < n; i += 1152) bagian.push(enc.encodeBuffer(pcm[0].subarray(i, i + 1152), ch > 1 ? pcm[1].subarray(i, i + 1152) : undefined));
    bagian.push(enc.flush());
    return simpan(new Blob(bagian, {type:'audio/mpeg'}), dasar(f) + '.mp3');
  }
  var v = new DataView(new ArrayBuffer(44 + n * ch * 2));
  function tulis(o, t){ for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
  tulis(0, 'RIFF'); v.setUint32(4, v.byteLength - 8, true); tulis(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, ch, true); v.setUint32(24, a.sampleRate, true); v.setUint32(28, a.sampleRate * ch * 2, true);
  v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); tulis(36, 'data'); v.setUint32(40, n * ch * 2, true);
  for (var s = 0; s < n; s++) for (var c = 0; c < ch; c++) v.setInt16(44 + (s * ch + c) * 2, pcm[c][s], true);
  simpan(new Blob([v], {type:'audio/wav'}), dasar(f) + '.wav');
}
async function untar(buf){
  var u = new Uint8Array(buf), baca = function(a, b){ return new TextDecoder().decode(u.subarray(a, b)).split('\0')[0]; };
  for (var o = 0, n = 0; o + 512 <= u.length && u[o]; ) {
    var nama = baca(o, o + 100), size = parseInt(baca(o + 124, o + 136), 8) || 0, t = u[o + 156];
    if (t === 48 || t === 0) { if (++n > 100) throw new Error('Maksimal 100 file.'); simpan(new Blob([u.slice(o + 512, o + 512 + size)]), nama.split('/').pop()); }
    o += 512 + Math.ceil(size / 512) * 512;
  }
}
async function ubah(f, ke){
  var j = jenis(f), n = dasar(f), i;
  if (KAT.Gambar.indexOf(j) > -1) return tulisGambar(await bacaGambar(f), ke, n);
  if (KAT.Audio.indexOf(j) > -1) return audio(f, ke);
  if (j === 'TXT') return teksKePdf(f);
  if (j === 'HTML') return teksKe(polos(await f.text()), n + '.txt');
  if (j === 'MD') {
    await muat(CDN + 'marked@12.0.2/marked.min.js');
    return teksKe('<!DOCTYPE html><meta charset="utf-8">' + marked.parse(await f.text()), n + '.html');
  }
  if (j === 'PDF') {
    var d = await bukaPdf(f), semua = '';
    for (i = 1; i <= d.numPages; i++) {
      if (ke === 'TXT') semua += (await (await d.getPage(i)).getTextContent()).items.map(function(x){ return x.str + (x.hasEOL ? '\n' : ''); }).join('') + '\n\n';
      else await tulisGambar(await gambarHalaman(d, i, 150 / 72), ke, n + '-' + i);
    }
    if (ke === 'TXT') { if (!semua.trim()) throw new Error('PDF ini tidak punya teks (kemungkinan hasil scan).'); teksKe(semua, n + '.txt'); }
    return;
  }
  if (j === 'DOCX') {
    await muat('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js');
    var data = {arrayBuffer: await f.arrayBuffer()};
    if (ke === 'TXT') return teksKe((await mammoth.extractRawText(data)).value, n + '.txt');
    return teksKe('<!DOCTYPE html><meta charset="utf-8">' + (await mammoth.convertToHtml(data)).value, n + '.html');
  }
  if (KAT.Data.indexOf(j) > -1) {
    await muat('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
    var wb;
    if (j === 'JSON') {
      var o = JSON.parse(await f.text()); wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(Array.isArray(o) ? o : [o]), 'Data');
    } else wb = /CSV|TSV/.test(j) ? XLSX.read(await f.text(), {type:'string', raw:true}) : XLSX.read(await f.arrayBuffer());
    if (ke === 'XLSX' || ke === 'ODS') return simpan(new Blob([XLSX.write(wb, {type:'array', bookType:ke.toLowerCase()})]), n + '.' + ke.toLowerCase());
    if (ke === 'JSON') {
      var hasil = {}; wb.SheetNames.forEach(function(s){ hasil[s] = XLSX.utils.sheet_to_json(wb.Sheets[s]); });
      return teksKe(JSON.stringify(hasil, null, 2), n + '.json');
    }
    return wb.SheetNames.forEach(function(s){
      var sh = wb.Sheets[s], nama = n + (wb.SheetNames.length > 1 ? '-' + s : '') + '.' + ke.toLowerCase();
      teksKe(ke === 'HTML' ? XLSX.utils.sheet_to_html(sh) : '\ufeff' + XLSX.utils.sheet_to_csv(sh, {FS: ke === 'TSV' ? '\t' : ','}), nama);
    });
  }
  if (j === 'TAR') return untar(await f.arrayBuffer());
  if (j === 'GZ' || j === 'TGZ') {
    var isi = await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    if (j === 'TGZ' || /\.tar\.gz$/i.test(f.name)) return untar(isi);
    return simpan(new Blob([isi]), n);
  }
  await muat(ZIPLIB);
  var z = await JSZip.loadAsync(f);
  if (j === 'PPTX' || j === 'EPUB') {
    var urutan, teks = [];
    var xml = async function(p){ return new DOMParser().parseFromString(await z.file(p).async('string'), 'application/xml'); };
    if (j === 'PPTX') urutan = Object.keys(z.files).filter(function(p){ return /^ppt\/slides\/slide\d+\.xml$/.test(p); }).sort(function(a, b){ return a.match(/\d+/)[0] - b.match(/\d+/)[0]; });
    else {
      var opf = (await xml('META-INF/container.xml')).getElementsByTagName('rootfile')[0].getAttribute('full-path');
      var x = await xml(opf), peta = {}, akar = opf.replace(/[^\/]*$/, '');
      Array.from(x.getElementsByTagName('item')).forEach(function(e){ peta[e.getAttribute('id')] = akar + decodeURIComponent(e.getAttribute('href')); });
      urutan = Array.from(x.getElementsByTagName('itemref')).map(function(e){ return peta[e.getAttribute('idref')]; });
    }
    for (i = 0; i < urutan.length; i++) teks.push(j === 'PPTX' ? Array.from((await xml(urutan[i])).getElementsByTagName('a:t')).map(function(e){ return e.textContent; }).join('\n') : polos(await z.file(urutan[i]).async('string')));
    return teksKe(teks.join('\n\n'), n + '.txt');
  }
  var daftarZip = Object.values(z.files).filter(function(e){ return !e.dir; });
  if (daftarZip.length > 100) throw new Error('Maksimal 100 file per ZIP.');
  for (i = 0; i < daftarZip.length; i++) simpan(await daftarZip[i].async('blob'), daftarZip[i].name.split('/').pop());
}
var DARI = '', KE = '';
ALAT.push({nama:'Konverter', ket:'Ubah gambar, dokumen, data, audio, dan arsip.', terima:'',
  opsi:'<div class="kv"><span>Ubah</span><button type="button" id="bdari">Semua file</button><span>jadi</span><button type="button" id="bke">Pilih format</button></div>'
    + '<div id="panelf" hidden><input id="cari" type="search" placeholder="Cari format, misalnya mp3" aria-label="Cari format"/><div id="chip"></div></div>',
  jalan:async function(files){
    if (!KE) throw new Error('Pilih format tujuan dulu.');
    if (KE === 'ZIP') {
      await muat(ZIPLIB);
      var z = new JSZip(); files.forEach(function(f, i){ z.file(z.file(f.name) ? i + '-' + f.name : f.name, f); });
      var b = await z.generateAsync({type:'blob', compression:'DEFLATE'});
      hasilFile = []; return simpan(b, 'arsip.zip');
    }
    return urut(files, function(f){ return ubah(f, KE); });
  }});

/* disembunyikan karena sudah dicakup Konverter */
ALAT = ALAT.filter(function(t){ return t.nama !== 'Ubah format gambar'; });

/* KLIP VIDEO OTOMATIS: 3 klip tegak + subtitle, semua di browser */
var asr, HURUF;
function hurufSub(){
  if (!HURUF) {
    var l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@900&display=swap';
    HURUF = new Promise(function(ok){ l.onload = ok; l.onerror = ok; })
      .then(function(){ return document.fonts.load('900 60px Montserrat'); }).catch(function(){});
    document.head.appendChild(l);
  }
  return HURUF;
}
async function suara(f){
  var ac = new AudioContext(), buf;
  try { buf = await ac.decodeAudioData(await f.arrayBuffer()); }
  catch (e) { throw new Error('Suara video ini tidak bisa dibaca. Coba file MP4 lain.'); }
  finally { ac.close(); }
  if (buf.duration > 1800) throw new Error('Video maksimal 30 menit.');
  var off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000), src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}
var pekerja;
function dengar(pcm){
  if (!pekerja) {
    var kode = "var asr; onmessage = async function(e){ try {"
      + " if (!asr) { var tf = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2'); asr = await tf.pipeline('automatic-speech-recognition', 'Xenova/whisper-base'); }"
      + " var r = await asr(e.data, {language:'indonesian', task:'transcribe', return_timestamps:true, chunk_length_s:30});"
      + " postMessage({chunks:r.chunks}); } catch (x) { postMessage({galat:x.message}); } };";
    pekerja = new Worker(URL.createObjectURL(new Blob([kode], {type:'text/javascript'})), {type:'module'});
  }
  return new Promise(function(ok, gagal){
    pekerja.onmessage = function(e){
      if (e.data.galat) return gagal(new Error(e.data.galat));
      ok((e.data.chunks || []).map(function(c){ return {a:c.timestamp[0], b:c.timestamp[1] || c.timestamp[0] + 3, t:c.text.trim()}; }).filter(function(c){ return c.t; }));
    };
    pekerja.onerror = function(){ pekerja = null; gagal(new Error('mesin subtitle tidak bisa dimuat')); };
    pekerja.postMessage(pcm);
  });
}
/* cari bagian menarik: banyak omongan, ada kata pancingan, suaranya hidup */
function cariKlip(pcm, omongan){
  var lama = pcm.length / 16000, pj = Math.min(30, Math.max(5, lama / 3)), calon = [];
  function keras(a, b){ var j = 0, n = 0; for (var i = Math.floor(a * 16000); i < b * 16000 && i < pcm.length; i += 400) { j += Math.abs(pcm[i]); n++; } return n ? j / n : 0; }
  /* tanpa teks: bagi video jadi 3 bagian, ambil yang suaranya paling hidup di tiap bagian */
  if (!omongan.length) {
    var bagian = lama / 3;
    return [0, 1, 2].map(function(i){
      var terbaik = i * bagian, nilai = -1;
      for (var m = i * bagian; m + pj <= (i + 1) * bagian + 0.1; m += 5) { var e = keras(m, m + pj); if (e > nilai) { nilai = e; terbaik = m; } }
      return {a:terbaik, b:Math.min(lama, terbaik + pj)};
    });
  }
  omongan.forEach(function(c){
    var a = c.a, b = a, teks = '';
    omongan.forEach(function(d){ if (d.a >= a && d.b <= a + pj * 1.15 && b - a < pj * 0.85) { b = d.b; teks += ' ' + d.t; } });
    if (b - a < pj * 0.75) return;
    var pancing = (teks.match(/[?!]|kenapa|gimana|ternyata|rahasia|cara|jangan|paling|pertama|penting|tips|gila|wow/gi) || []).length;
    calon.push({a:a, b:Math.min(lama, b), nilai:10 + teks.split(' ').length / (b - a) + Math.min(pancing, 5) * 0.6 + keras(a, b) * 10});
  });
  for (var a = 0; a + pj <= lama + 0.1; a += pj / 3) calon.push({a:a, b:Math.min(lama, a + pj), nilai:keras(a, a + pj)});
  var pilih = [];
  calon.sort(function(x, y){ return y.nilai - x.nilai; }).forEach(function(c){
    if (pilih.length < 3 && pilih.every(function(p){ return c.b <= p.a + 1 || c.a >= p.b - 1; })) pilih.push(c);
  });
  return pilih;
}
function potonganSub(omongan, k){
  var hasil = [];
  omongan.forEach(function(c){
    if (c.b <= k.a || c.a >= k.b) return;
    var kata = c.t.split(/\s+/), per = (c.b - c.a) / kata.length;
    for (var j = 0; j < kata.length; j += 3) hasil.push({a:c.a + j * per - k.a, b:c.a + Math.min(kata.length, j + 3) * per - k.a, kata:kata.slice(j, j + 3)});
  });
  return hasil;
}
/* subtitle: huruf tebal, muncul membesar, kata aktif berkotak kuning */
function tulisSub(x, sub, t, w, h){
  var s = sub.filter(function(q){ return t >= q.a && t < q.b; })[0];
  if (!s) return;
  var kata = s.kata.map(function(k){ return k.toUpperCase(); }), kini = Math.floor((t - s.a) / (s.b - s.a) * kata.length), ukur = 62;
  x.save(); x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = '#000';
  x.font = '900 ' + ukur + 'px Montserrat, Arial Black, sans-serif';
  var sp = x.measureText(' ').width, lebar = kata.map(function(k){ return x.measureText(k).width; });
  var total = lebar.reduce(function(a, b){ return a + b; }, sp * (kata.length - 1));
  var skala = Math.min(1, w * 0.88 / total) * (0.85 + 0.15 * Math.min(1, (t - s.a) / 0.12));
  x.translate(w / 2, h * 0.76); x.scale(skala, skala);
  var kiri = -total / 2;
  kata.forEach(function(k, i){
    if (i === kini) { x.fillStyle = '#ffd23f'; x.fillRect(kiri - 10, -ukur * 0.65, lebar[i] + 20, ukur * 1.3); x.fillStyle = '#111'; }
    else { x.lineWidth = 14; x.strokeText(k, kiri, 0); x.fillStyle = '#fff'; }
    x.fillText(k, kiri, 0); kiri += lebar[i] + sp;
  });
  x.restore();
}
async function rekam(f, k, sub, ac, no){
  var v = document.createElement('video'), url = URL.createObjectURL(f);
  v.src = url; v.preload = 'auto'; v.playsInline = true;
  await new Promise(function(ok, gagal){ v.onloadedmetadata = ok; v.onerror = function(){ gagal(new Error('Video ini tidak bisa diputar browser.')); }; });
  var c = document.createElement('canvas'); c.width = 540; c.height = 960;
  var mini = document.createElement('canvas'); mini.width = 27; mini.height = 48;
  var mx = mini.getContext('2d');
  var x = c.getContext('2d'), sumber = ac.createMediaElementSource(v), keluar = ac.createMediaStreamDestination();
  sumber.connect(keluar);
  var aliran = c.captureStream(30);
  keluar.stream.getAudioTracks().forEach(function(t){ aliran.addTrack(t); });
  var tipe = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm'].filter(function(t){ return MediaRecorder.isTypeSupported(t); })[0];
  var rec = new MediaRecorder(aliran, {mimeType:tipe, videoBitsPerSecond:2500000}), potong = [];
  rec.ondataavailable = function(e){ potong.push(e.data); };
  var selesai = new Promise(function(ok){ rec.onstop = ok; });
  await new Promise(function(ok){ v.onseeked = ok; v.currentTime = k.a + 0.001; });
  function lukis(){
    var vw = v.videoWidth, vh = v.videoHeight, s = Math.max(27 / vw, 48 / vh);
    mx.drawImage(v, (27 - vw * s) / 2, (48 - vh * s) / 2, vw * s, vh * s);
    x.drawImage(mini, 0, 0, 540, 960);
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, 540, 960);
    s = Math.min(540 / vw, 960 / vh);
    x.drawImage(v, (540 - vw * s) / 2, (960 - vh * s) / 2, vw * s, vh * s);
    x.save(); x.scale(0.75, 0.75); tulisSub(x, sub, v.currentTime - k.a, 720, 1280); x.restore();
  }
  lukis(); rec.start(); await v.play();
  await new Promise(function(ok){
    var akhir = 0;
    (function putar(waktu){
      if (v.currentTime >= k.b || v.ended) return ok();
      if (!waktu || waktu - akhir > 30) {
        akhir = waktu || 0; lukis();
        $('status').textContent = 'Membuat klip ' + no + ': ' + Math.max(0, Math.round(v.currentTime - k.a)) + ' / ' + Math.round(k.b - k.a) + ' detik. Jangan pindah tab.';
      }
      requestAnimationFrame(putar);
    })();
  });
  v.pause(); rec.stop(); await selesai; URL.revokeObjectURL(url);
  return new Blob(potong, {type:tipe.split(';')[0]});
}
ALAT.push({nama:'Klip video', ket:'Upload video, dapat 3 klip bersubtitle.', terima:'video/*',
  opsi:'<video id="pv" controls playsinline hidden></video>',
  jalan:async function(files){
    var ac = new AudioContext();
    try {
      await ac.resume();
      $('status').textContent = 'Membaca suara video...';
      var pcm = await suara(files[0]), tanpa = '', teks = [];
      var klip = cariKlip(pcm, []);
      if (!klip.length) throw new Error('Video terlalu pendek.');
      for (var n = 0; n < klip.length; n++) {
        $('status').textContent = 'Membuat subtitle klip ' + (n + 1) + ' dari ' + klip.length + '. Pertama kali agak lama.';
        var omongan = [];
        if (!tanpa) {
          try { omongan = await dengar(pcm.slice(Math.floor(klip[n].a * 16000), Math.floor(klip[n].b * 16000))); }
          catch (e) { tanpa = ' Mesin subtitle gagal dimuat, jadi klip dibuat tanpa subtitle.'; }
        }
        teks.push(potonganSub(omongan, {a:0, b:klip[n].b - klip[n].a}));
      }
      await hurufSub();
      for (var i = 0; i < klip.length; i++) {
        var b = await rekam(files[0], klip[i], teks[i], ac, i + 1);
        simpan(b, dasar(files[0]) + '-klip' + (i + 1) + (b.type === 'video/mp4' ? '.mp4' : '.webm'));
        var tautan = $('hasil').lastChild, p = document.createElement('video');
        p.controls = true; p.src = tautan.href; p.className = 'pratayang';
        $('hasil').insertBefore(p, tautan);
      }
      hasilFile = [];
      if (tanpa) setTimeout(function(){ $('status').textContent += tanpa; }, 0);
    } finally { ac.close(); }
  }});

/* alat yang SUDAH dibuatkan halamannya di Blogger */
var SUDAH = ['klip-video','konverter','kompres-gambar','ubah-format-gambar','gambar-ke-pdf','gabung-pdf','ambil-halaman-pdf','putar-pdf','hapus-halaman-pdf','nomor-halaman-pdf','pdf-ke-jpg'];
/* halaman yang alamatnya diberi angka oleh Blogger */
var KHUSUS = {'kompres-gambar':'/p/kompres-gambar_01034727956.html'};
function alamat(t){ if (KHUSUS[slug(t)]) return KHUSUS[slug(t)]; var s = slug(t); return SUDAH.indexOf(s) > -1 ? '/p/' + s + '.html' : '/#' + s; }
/* TAMPILAN: kotak upload, daftar file, hasil */
var pilihan = [], hasilFile = [];
var gaya = document.createElement('style');
gaya.textContent = '.dihalaman{display:block;box-shadow:0 8px 30px rgba(15,61,62,.12);text-align:center;border-radius:18px}'
 + 'dialog h2{margin:0 0 4px;font-size:28px}'
 + '.zona{display:block;border:2px dashed var(--hijau);border-radius:14px;background:var(--muda);padding:40px 16px;margin:16px 0;text-align:center;cursor:pointer}'
 + '.zona.aktif{border-color:var(--emas);background:#fdf6e8}.zona:focus-within{outline:3px solid var(--emas)}'
 + '.zona{position:relative}.zona input{position:absolute;left:0;top:0;width:100%;height:100%;margin:0;padding:0;opacity:0;cursor:pointer;font-size:100px}.zona b{display:inline-block;background:var(--hijau);color:#fff;border-radius:8px;padding:12px 26px}'
 + '.zona span{display:block;margin-top:8px;color:var(--redup)}'
 + '.baris{display:flex;align-items:center;gap:10px;border:1px solid var(--garis);border-radius:10px;padding:8px;margin:8px 0;text-align:left}'
 + '.baris img{width:46px;height:46px;object-fit:cover;border-radius:6px}.baris span{flex:1;min-width:0;word-break:break-all}'
 + '.baris button{border:1px solid var(--garis);background:#fff;border-radius:6px;padding:4px 10px;cursor:pointer}'
 + '#hasil a{display:block;background:var(--emas);color:var(--teks);font-weight:600;text-decoration:none;border-radius:8px;padding:12px;text-align:center}'
 + '.artikel{color:var(--redup);text-align:center}'
 + '.post-share-buttons,.sharing,.byline,.post-footer,.post-header,.blog-pager,.feed-links{display:none!important}';
document.head.appendChild(gaya);

var zona = document.createElement('label'), daftar = document.createElement('div');
zona.className = 'zona';
zona.innerHTML = '<b>Pilih file</b><span>atau seret file ke sini</span>';
$('file').parentNode.insertBefore(zona, $('file'));
zona.appendChild($('file'));
zona.parentNode.insertBefore(daftar, zona.nextSibling);

function ukuran(n){ return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB'; }
function tombol(teks, label, fn){
  var b = document.createElement('button');
  b.type = 'button'; b.textContent = teks; b.setAttribute('aria-label', label); b.onclick = fn;
  return b;
}
function gambarkan(){
  daftar.innerHTML = '';
  pilihan.forEach(function(f, i){
    var r = document.createElement('div'), t = document.createElement('span');
    r.className = 'baris';
    if (f.type.indexOf('image/') === 0) {
      var img = document.createElement('img');
      img.alt = ''; img.src = URL.createObjectURL(f);
      img.onload = function(){ URL.revokeObjectURL(img.src); };
      r.appendChild(img);
    }
    t.textContent = f.name + ' (' + ukuran(f.size) + ')';
    r.appendChild(t);
    if (i > 0) r.appendChild(tombol('\u2191', 'Naikkan urutan', function(){ pilihan.splice(i - 1, 0, pilihan.splice(i, 1)[0]); bersih(); gambarkan(); }));
    r.appendChild(tombol('Hapus', 'Hapus ' + f.name, function(){ pilihan.splice(i, 1); bersih(); gambarkan(); }));
    daftar.appendChild(r);
  });
}
function bersih(){ hasilFile = []; $('hasil').innerHTML = ''; $('status').textContent = ''; }
function tambah(list){
  if ($('jalan').disabled) return;
  var pdfSaja = $('file').accept === 'application/pdf';
  var cocok = Array.prototype.filter.call(list, function(f){
    return pdfSaja ? (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) : f.type.indexOf('image/') === 0;
  });
  if (!cocok.length) { $('status').textContent = 'Jenis file tidak cocok untuk alat ini.'; return; }
  pilihan = $('file').multiple ? pilihan.concat(cocok) : [cocok[0]];
  bersih(); gambarkan();
}
$('file').onchange = function(){ tambah(this.files); this.value = ''; };
zona.ondragover = function(e){ e.preventDefault(); zona.classList.add('aktif'); };
zona.ondragleave = function(){ zona.classList.remove('aktif'); };
zona.ondrop = function(e){ e.preventDefault(); zona.classList.remove('aktif'); tambah(e.dataTransfer.files); };

function unduhSemua(){
  if (hasilFile.length < 2) return;
  var sc = document.createElement('script');
  sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  var asal = hasilFile.slice();
  sc.onload = function(){
    var z = new JSZip();
    asal.forEach(function(h, i){ z.file((i + 1) + '-' + h.nama, h.blob); });
    z.generateAsync({type:'blob'}).then(function(b){ if (hasilFile.length && hasilFile[0] === asal[0]) simpan(b, 'semua-hasil.zip'); });
  };
  document.body.appendChild(sc);
}

var aktif = 0;
function slug(t){ return t.nama.toLowerCase().replace(/ /g, '-'); }
function buka(){
  var i = ALAT.findIndex(function(t){ return location.pathname === alamat(t) || '#' + slug(t) === location.hash; });
  if (i < 0) { if ($('panel').open) $('panel').close(); return; }
  aktif = i;
  var t = ALAT[i];
  $('judul').textContent = t.nama;
  $('ket').textContent = t.ket;
  $('file').value = '';
  $('file').accept = t.terima;
  $('file').multiple = /kompres|ubah|gambar-ke|gabung|konverter/.test(slug(t));
  $('opsi').innerHTML = t.opsi;
  $('status').textContent = '';
  $('hasil').innerHTML = '';
  pilihan = []; hasilFile = []; gambarkan();
  if (location.pathname === alamat(t)) { $('panel').classList.add('dihalaman'); if (!$('panel').open) $('panel').show(); }
  else if (!$('panel').open) $('panel').showModal();
}
/* ikon tiap alat (garis sederhana buatan sendiri) */
var IKON = {
  'Konverter':'M5 9h13l-4-4M19 15H6l4 4',
  'Kompres gambar':'M4 4l5 5M9 4v5H4M20 4l-5 5M15 4v5h5M4 20l5-5M4 15h5v5M20 20l-5-5M20 15h-5v5',
  'Gambar ke PDF':'M4 4h16v16H4zM4 17l5-5 4 4 3-3 4 4M15 8h.01',
  'Gabung PDF':'M8 3h11v13H8zM5 8v13h11M13.5 6.5v6M10.5 9.5h6',
  'Ambil halaman PDF':'M5 3h9l5 5v13H5zM9 14h7M13 11l3 3-3 3',
  'Putar PDF':'M19 12a7 7 0 1 1-2.5-5.4M17 3v4h-4',
  'Hapus halaman PDF':'M5 3h9l5 5v13H5zM9 12l6 6M15 12l-6 6',
  'Nomor halaman PDF':'M5 3h9l5 5v13H5zM9 13l2-2v7M13 12h3l-3 6h3',
  'PDF ke JPG':'M5 3h9l5 5v13H5zM7 18l3-4 3 3 2-2 2 3M10 9h.01'
};
IKON['Klip video'] = 'M4 6h16v12H4zM10 9l5 3-5 3z';
function ikon(nama){
  return '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (IKON[nama] || 'M5 3h9l5 5v13H5z') + '"/></svg>';
}
gaya.textContent += '.ik{width:44px;height:44px;padding:10px;border-radius:10px;background:var(--hijau);fill:none;stroke:var(--emas);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;margin-bottom:12px}';
ALAT.forEach(function(t){
  var g = /pdf/i.test(t.nama) ? 'pdf' : 'img';
  var m = document.createElement('a');
  m.href = alamat(t); m.textContent = t.nama;
  m.onclick = function(){ m.closest('details').open = false; };
  $('m-' + g).appendChild(m);
  var k = document.createElement('a');
  k.className = 'kartu'; k.href = alamat(t);
  k.innerHTML = '<h3></h3><p></p>';
  k.firstChild.textContent = t.nama; k.lastChild.textContent = t.ket;
  k.insertAdjacentHTML('afterbegin', ikon(t.nama));
  if ($('k-' + g)) $('k-' + g).appendChild(k);
});
$('tutup').onclick = function(){ $('panel').close(); };
$('panel').onclose = function(){ history.replaceState(null, '', location.pathname + location.search); };
window.addEventListener('hashchange', buka);
$('jalan').onclick = function(){
  var files = pilihan.slice();
  if (!files.length) { $('status').textContent = 'Pilih file dulu.'; return; }
  bersih();
  $('status').textContent = 'Lagi diproses...';
  $('jalan').disabled = true;
  Promise.resolve().then(function(){ return ALAT[aktif].jalan(files); })
    .then(function(){
      var jumlah = function(n, x){ return n + (x.size || x.blob.size); };
      $('status').textContent = ALAT[aktif].nama === 'Kompres gambar' ? 'Selesai. Total ' + ukuran(files.reduce(jumlah, 0)) + ' jadi ' + ukuran(hasilFile.reduce(jumlah, 0)) + '.' : 'Selesai. Klik tombol untuk mengunduh.';
      unduhSemua();
    })
    .catch(function(e){ $('status').textContent = 'Gagal: ' + e.message; })
    .then(function(){ $('jalan').disabled = false; });
};
/* FITUR DETAIL: Kompres gambar dan PDF ke JPG */
var KOMPRES = ALAT[0], JPG = ALAT.filter(function(t){ return t.nama === 'PDF ke JPG'; })[0];
var jeda, giliran = 0;
function jadwal(){
  /* tidak memproses otomatis: hanya buang hasil lama, pengguna klik Proses */
  if (ALAT[aktif] === KOMPRES && !$('jalan').disabled) bersih();
}

KOMPRES.opsi = 'Pangkas ukuran sekitar <b id="persen">10%</b><input id="q" type="range" min="1" max="95" step="1" value="10"/>'
  + 'Target ukuran per foto dalam KB (opsional)<input id="kb" type="number" min="10" placeholder="contoh: 100"/>'
  + 'Lebar maksimal dalam piksel (opsional)<input id="w" type="number" min="50" placeholder="ukuran asli"/>';

async function kecilkan(f){
  var lebar = +$('w').value || 0, target = (+$('kb').value || 0) * 1024;
  var c = await kanvas(f, lebar);
  if (!target) return keBlob(c, 'image/jpeg', 1 - $('q').value / 100);
  for (var n = 0; n < 12; n++) {
    var bawah = 0.1, atas = 0.95, hasil = null;
    for (var i = 0; i < 6; i++) {
      var q = (bawah + atas) / 2, b = await keBlob(c, 'image/jpeg', q);
      if (b.size <= target) { hasil = b; bawah = q; } else atas = q;
    }
    if (hasil) return hasil;
    c = await kanvas(f, Math.max(1, Math.round(c.width * 0.8)));
  }
  throw new Error('Target ukuran terlalu kecil untuk ' + f.name);
}
KOMPRES.jalan = function(files){
  return urut(files, async function(f){
    var b = await kecilkan(f), nama = dasar(f) + '-kecil.jpg';
    if (f.type === 'image/jpeg' && !+$('w').value && b.size >= f.size) { b = f; nama = f.name; }
    simpan(b, nama);
    $('hasil').lastChild.textContent += ', asli ' + ukuran(f.size);
  });
};

JPG.opsi = '<div id="atur" hidden>Resolusi<select id="dpi"><option value="96">Kecil (96 DPI)</option><option value="150" selected>Sedang (150 DPI)</option><option value="200">Tajam (200 DPI)</option></select>'
  + 'Kualitas JPG<select id="mutu"><option value="0.7">Hemat</option><option value="0.9" selected>Bagus</option><option value="1">Maksimal</option></select></div>'
  + '<div id="hlm" class="hlm"></div>';

function bukaPdf(f){
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  return f.arrayBuffer().then(function(b){ return pdfjsLib.getDocument({data:b}).promise; });
}
async function gambarHalaman(d, n, skala){
  var p = await d.getPage(n), v = p.getViewport({scale:skala}), c = document.createElement('canvas');
  c.width = v.width; c.height = v.height;
  await p.render({canvasContext:c.getContext('2d'), viewport:v}).promise;
  return c;
}
async function pratinjau(){
  var ini = ++giliran, kotak = $('hlm');
  if (!kotak) return;
  kotak.innerHTML = ''; $('atur').hidden = !pilihan.length;
  if (!pilihan.length) return;
  try {
    var d = await bukaPdf(pilihan[0]);
    if (ini !== giliran) return;
    var semua = tombol('Pilih / kosongkan semua', 'Pilih atau kosongkan semua halaman', function(){
      var cek = Array.from(kotak.querySelectorAll('input')), isi = cek.some(function(x){ return !x.checked; });
      cek.forEach(function(x){ x.checked = isi; });
    });
    semua.className = 'semua';
    kotak.appendChild(semua);
    var label = [];
    for (var n = 1; n <= d.numPages; n++) {
      var l = document.createElement('label');
      l.innerHTML = '<input type="checkbox" checked value="' + n + '"/> ' + n;
      kotak.appendChild(l); label.push(l);
    }
    for (var i = 0; i < label.length; i++) {
      var c = await gambarHalaman(d, i + 1, 0.25);
      if (ini !== giliran) return;
      label[i].insertBefore(c, label[i].firstChild);
    }
  } catch (e) { if (ini === giliran) $('status').textContent = 'PDF tidak bisa dibuka: ' + e.message; }
}
JPG.jalan = async function(files){
  var no = Array.from($('hlm').querySelectorAll('input:checked')).map(function(x){ return +x.value; });
  if (!no.length) throw new Error('Pilih minimal satu halaman.');
  var skala = $('dpi').value / 72, mutu = +$('mutu').value, d = await bukaPdf(files[0]);
  return urut(no, async function(n){
    var j = await keBlob(await gambarHalaman(d, n, skala), 'image/jpeg', mutu);
    simpan(j, dasar(files[0]) + '-' + n + '.jpg');
  });
};

var gambarLama = gambarkan;
gambarkan = function(){
  gambarLama();
  if (ALAT[aktif] === JPG) pratinjau();
  if (ALAT[aktif] === KOMPRES && pilihan.length) {
    daftar.appendChild(tombol('Hapus semua', 'Hapus semua file', function(){ pilihan = []; bersih(); gambarLama(); }));
    jadwal();
  }
};
$('opsi').addEventListener('change', function(){
  if (ALAT[aktif] !== KOMPRES) return;
  jadwal();
});
$('opsi').addEventListener('input', function(e){ if (e.target.id === 'q' && $('persen')) $('persen').textContent = e.target.value + '%'; });
gaya.textContent += '.hlm{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;max-height:340px;overflow:auto;margin-bottom:14px}'
  + '.hlm label{border:1px solid var(--garis);border-radius:8px;padding:6px;cursor:pointer}.hlm canvas{display:block;max-width:110px;height:auto;margin-bottom:4px}'
  + '.hlm input{width:auto;margin:0}.hlm .semua{width:100%;background:var(--muda);border:0;padding:8px;cursor:pointer}';

/* terima JFIF/JFI dan atur pilihan format konverter */
ALAT.forEach(function(t){ if (t.terima === 'image/*') t.terima = 'image/*,.jfif,.jfi'; });
tambah = function(list){
  if ($('jalan').disabled) return;
  var t = ALAT[aktif], cocok = Array.prototype.filter.call(list, function(f){
    if (t.nama === 'Konverter') return !DARI || jenis(f) === DARI;
    if (t.terima === 'application/pdf') return /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
    return f.type.indexOf('image/') === 0 || /\.(jfif|jfi)$/i.test(f.name);
  });
  if (!cocok.length) { $('status').textContent = 'Jenis file tidak cocok untuk alat ini.'; return; }
  pilihan = $('file').multiple ? pilihan.concat(cocok) : [cocok[0]];
  bersih(); gambarkan();
};
var gambarSebelum = gambarkan, mode = '';
function tujuan(){
  var asal = pilihan.length ? pilihan.map(jenis) : (DARI ? [DARI] : []);
  if (!asal.length) return Object.keys(TUJUAN).reduce(function(a, k){ TUJUAN[k].forEach(function(x){ if (a.indexOf(x) < 0) a.push(x); }); return a; }, ['ZIP']);
  return (TUJUAN[asal[0]] || []).filter(function(k){ return asal.every(function(d){ return (TUJUAN[d] || []).indexOf(k) > -1; }); }).concat(pilihan.length ? ['ZIP'] : []);
}
function label(){
  if (!$('bke')) return;
  $('bdari').textContent = (DARI || 'Semua file') + ' \u25be';
  $('bke').textContent = (KE || 'Pilih format') + ' \u25be';
}
function isiPanel(){
  var cari = $('cari').value.trim().toUpperCase(), kotak = $('chip');
  kotak.innerHTML = '';
  var kelompok = mode === 'dari' ? KAT : {Gambar:'JPG JPEG PNG WEBP BMP GIF TIFF ICO', Dokumen:'PDF TXT HTML', Data:'CSV TSV JSON XLSX ODS', Audio:'MP3 WAV', Arsip:'ZIP EKSTRAK'};
  var boleh = mode === 'ke' ? tujuan() : null;
  Object.keys(kelompok).forEach(function(k){
    var isi = (Array.isArray(kelompok[k]) ? kelompok[k] : kelompok[k].split(' ')).filter(function(x){ return x.indexOf(cari) > -1 && (!boleh || boleh.indexOf(x) > -1); });
    if (!isi.length) return;
    var h = document.createElement('h4'), g = document.createElement('div');
    h.textContent = k; g.className = 'chips';
    isi.forEach(function(x){ g.appendChild(tombol(x, x, function(){
      if (mode === 'dari') { DARI = x; KE = ''; pilihan = []; $('file').accept = '.' + x.toLowerCase(); }
      else KE = x;
      $('panelf').hidden = true; bersih(); gambarSebelum(); label();
    })); });
    kotak.appendChild(h); kotak.appendChild(g);
  });
  if (!kotak.firstChild) kotak.textContent = 'Format tidak tersedia untuk file ini.';
}
function bukaPanel(m){
  var p = $('panelf');
  if (!p.hidden && mode === m) { p.hidden = true; return; }
  mode = m; p.hidden = false; $('cari').value = ''; isiPanel();
}
$('opsi').addEventListener('click', function(e){
  if (e.target.id === 'bdari') bukaPanel('dari');
  if (e.target.id === 'bke') bukaPanel('ke');
});
$('opsi').addEventListener('input', function(e){ if (e.target.id === 'cari') isiPanel(); });
gambarkan = function(){
  gambarSebelum();
  var ini = ALAT[aktif].nama === 'Konverter';
  if (ini) zona.parentNode.insertBefore($('opsi'), zona);
  else daftar.parentNode.insertBefore($('opsi'), daftar.nextSibling);
  if (!ini) return;
  if (!pilihan.length && !$('hasil').firstChild && !$('file').accept) { DARI = ''; KE = ''; }
  if (tujuan().indexOf(KE) < 0) KE = '';
  $('panelf').hidden = true; label();
};
gaya.textContent += '.kv{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:10px;margin:12px 0;font-weight:600}'
  + '.kv button{font:600 18px "Sora",sans-serif;background:#fff;border:2px solid var(--hijau);border-radius:999px;padding:10px 22px;cursor:pointer;color:var(--hijau)}'
  + '#panelf{border:1px solid var(--garis);border-radius:14px;background:var(--muda);padding:12px;max-height:320px;overflow:auto;text-align:left}#panelf h4{margin:8px 0}'
  + '.chips{display:flex;flex-wrap:wrap;gap:8px}.chips button{border:0;border-radius:999px;background:var(--hijau);color:#fff;padding:8px 16px;cursor:pointer}.chips button:hover{background:var(--emas);color:var(--teks)}';

/* KOMPRES: mode penggeser / ukuran, format asli, kartu hasil */
var modeKom = 'geser';
KOMPRES.opsi = '<div class="tab"><button type="button" id="tgeser">Penggeser</button><button type="button" id="tukur">Ukuran</button></div>'
  + '<div id="bgeser">Tingkat kompresi: <b id="persen">60%</b><input id="q" type="range" min="5" max="95" step="5" value="60"/></div>'
  + '<div id="bukur" hidden>Ukuran maksimal per foto<div class="dua"><input id="kb" type="number" min="1" value="100" aria-label="Ukuran target"/><select id="satuan" aria-label="Satuan"><option value="1024">KB</option><option value="1048576">MB</option></select></div></div>'
  + 'Format hasil<select id="fh"><option value="asli">Sama seperti asli (PNG tetap PNG)</option><option value="jpg">JPG (biasanya paling kecil)</option></select>'
  + 'Lebar maksimal dalam piksel (opsional)<input id="w" type="number" min="50" placeholder="ukuran asli"/>';

/* PNG: bulatkan warna sedikit demi sedikit (per baris) sampai pas di bawah target */
async function pngPas(c, target){
  var w = c.width, h = c.height, asli = c.getContext('2d').getImageData(0, 0, w, h);
  var k = document.createElement('canvas'); k.width = w; k.height = h;
  function buat(s1, s2, p){
    var d = new Uint8ClampedArray(asli.data);
    for (var y = 0; y < h; y++) {
      var s = Math.floor((y + 1) * p) > Math.floor(y * p) ? s2 : s1;
      if (s === 1) continue;
      for (var i = y * w * 4, akhir = i + w * 4; i < akhir; i += 4) {
        d[i] = Math.round(d[i] / s) * s; d[i + 1] = Math.round(d[i + 1] / s) * s; d[i + 2] = Math.round(d[i + 2] / s) * s;
      }
    }
    k.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0);
    return keBlob(k, 'image/png');
  }
  var b = await buat(1, 1, 0), lalu = 1, tingkat = [2, 4, 8, 16, 32];
  if (b.size <= target) return {blob:b, pas:true};
  for (var t = 0; t < tingkat.length; t++) {
    b = await buat(tingkat[t], tingkat[t], 0);
    if (b.size <= target) {
      var bawah = 0, atas = 1;
      for (var n = 0; n < 6; n++) {
        var m = (bawah + atas) / 2, x = await buat(lalu, tingkat[t], m);
        if (x.size <= target) { b = x; atas = m; } else bawah = m;
      }
      return {blob:b, pas:true};
    }
    lalu = tingkat[t];
  }
  return {blob:b, pas:false};
}
async function kecilkan(f){
  var tipe = $('fh').value === 'asli' && /png|webp/.test(f.type) ? f.type : 'image/jpeg';
  var gbr = await createImageBitmap(f), lebar = Math.min(gbr.width, +$('w').value || gbr.width);
  function lukis(w){
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(gbr.height * w / gbr.width));
    var x = c.getContext('2d');
    if (tipe === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
    x.drawImage(gbr, 0, 0, c.width, c.height);
    return c;
  }
  function sandi(c, q){
    if (tipe !== 'image/png') return keBlob(c, tipe, q);
    var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    return new Blob([UPNG.encode([d.buffer], c.width, c.height, q >= 1 ? 0 : Math.round(16 + q * 240))], {type:tipe});
  }
  var c = lukis(lebar);
  var geser = modeKom === 'geser';
  var target = geser ? f.size * (1 - $('q').value / 100) : $('kb').value * $('satuan').value;
  if (!target) throw new Error('Isi ukuran target dulu.');
  if (!geser && f.size <= target && !+$('w').value && ($('fh').value === 'asli' || f.type === 'image/jpeg')) return f;
  if (tipe === 'image/png') {
    var r = await pngPas(c, target);
    for (var u = 0; !geser && !r.pas && u < 10; u++) { lebar *= 0.85; c = lukis(lebar); r = await pngPas(c, target); }
    return r.blob;
  }
  for (var n = 0; n < 15; n++) {
    var bawah = 0.05, atas = 1, hasil = null;
    var penuh = await sandi(c, 1);
    if (penuh.size <= target) return penuh;
    for (var i = 0; i < 7; i++) {
      var q = (bawah + atas) / 2, b = await sandi(c, q);
      if (b.size <= target) { hasil = b; bawah = q; } else atas = q;
    }
    if (hasil) return hasil;
    if (geser) return sandi(c, 0.05);
    lebar *= 0.85; c = lukis(lebar);
  }
  throw new Error('Target terlalu kecil untuk ' + f.name);
}
KOMPRES.jalan = function(files){
  return urut(files, async function(f){
    var b = await kecilkan(f), akhiran = b.type.split('/')[1].replace('jpeg', 'jpg');
    var nama = dasar(f) + '-kecil.' + akhiran;
    if (b.type === f.type && !+$('w').value && b.size >= f.size) { b = f; nama = f.name; }
    simpan(b, nama);
    var a = $('hasil').lastChild, kartu = document.createElement('div'), img = new Image(), info = document.createElement('p');
    var hemat = Math.round((1 - b.size / f.size) * 100);
    kartu.className = 'khasil'; img.src = a.href; img.alt = 'Pratinjau ' + nama;
    info.textContent = ukuran(f.size) + ' \u2192 ' + ukuran(b.size) + (hemat > 0 ? ' (hemat ' + hemat + '%)' : ' (sudah paling kecil dengan pengaturan ini)');
    a.textContent = 'Unduh ' + nama;
    $('hasil').insertBefore(kartu, a); kartu.appendChild(img); kartu.appendChild(info); kartu.appendChild(a);
  });
};
$('opsi').addEventListener('click', function(e){
  if (e.target.id !== 'tgeser' && e.target.id !== 'tukur') return;
  modeKom = e.target.id === 'tukur' ? 'ukuran' : 'geser';
  $('bgeser').hidden = modeKom !== 'geser'; $('bukur').hidden = modeKom === 'geser';
  jadwal();
});
var gambarAkhir = gambarkan;
gambarkan = function(){
  gambarAkhir();
  if (ALAT[aktif] === KOMPRES && $('bukur')) { $('bgeser').hidden = modeKom !== 'geser'; $('bukur').hidden = modeKom === 'geser'; }
};
gaya.textContent += '.tab{display:flex;justify-content:center;gap:8px;margin:8px 0}.tab button{border:2px solid var(--hijau);background:#fff;border-radius:999px;padding:8px 20px;cursor:pointer;font-weight:600}.tab button:focus{background:var(--emas)}'
  + '.dua{display:flex;gap:8px}.dua select{width:110px}.khasil{border:1px solid var(--garis);border-radius:12px;padding:12px;margin-top:12px}.khasil img{max-width:100%;max-height:240px}';


/* sambungan antarmuka Klip video */
var tambahLama = tambah;
tambah = function(list){
  if (ALAT[aktif].nama !== 'Klip video') return tambahLama(list);
  var f = Array.prototype.filter.call(list, function(x){ return /^video\//.test(x.type) || /\.(mp4|mov|webm|mkv)$/i.test(x.name); })[0];
  if (!f || $('jalan').disabled) return;
  pilihan = [f]; bersih(); gambarkan();
  var pv = $('pv'); pv.src = URL.createObjectURL(f); pv.hidden = false;
};
gaya.textContent += '#pv,.pratayang{width:100%;max-height:360px;background:#000;border-radius:10px;margin-top:10px}#pv[hidden]{display:none}'
  + '.pratayang{max-height:480px}';

buka();

/* PETA SITUS: daftar artikel terisi otomatis dari feed Blogger */
if (location.pathname === '/p/peta-situs.html') {
  fetch('/feeds/posts/summary?alt=json&max-results=150').then(function(r){ return r.json(); }).then(function(d){
    var kotak = document.createElement('div'), h = document.createElement('h2'), ul = document.createElement('ul');
    h.textContent = 'Semua artikel';
    (d.feed.entry || []).forEach(function(e){
      var li = document.createElement('li'), a = document.createElement('a');
      a.textContent = e.title.$t;
      a.href = e.link.filter(function(l){ return l.rel === 'alternate'; })[0].href;
      li.appendChild(a); ul.appendChild(li);
    });
    kotak.appendChild(h); kotak.appendChild(ul);
    kotak.style.textAlign = 'left';
    document.querySelector('.artikel').appendChild(kotak);
  }).catch(function(){});
}
