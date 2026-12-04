/**
 * Test đồng bộ hai chiều Excel ↔ Sheet.
 *   node --test apps-script/dong-bo-2-chieu/test/chay_thu.js
 */
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var test = require('node:test');
var assert = require('node:assert/strict');

var root = path.join(__dirname, '..');
var context = {
  console: console,
  Date: Date,
  Number: Number,
  String: String,
  Object: Object,
  Array: Array,
  RegExp: RegExp,
  Error: Error,
  Math: Math,
  isFinite: isFinite,
  isNaN: isNaN,
  parseInt: parseInt,
  parseFloat: parseFloat,
  JSON: JSON,
  Intl: Intl
};
vm.createContext(context);
['Config.gs', 'Xlsx.gs', 'Logic.gs', 'DongBo.gs'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, { filename: f });
});

var DM = context.TEN_SHEET_DM;
var GIA = 'Đơn Giá (Gồm VAT 8%)';
var TEN = 'Tên Sản Phẩm';

function lucSaigon(y, thang, ngay, gio, phut) {
  return new Date(Date.UTC(y, thang - 1, ngay, gio - 7, phut, 0));
}

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

function xmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function cellInline(ref, text, style) {
  var s = style ? ' s="' + style + '"' : '';
  return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t>' + xmlEscape(text) + '</t></is></c>';
}

function cellNum(ref, n) {
  return '<c r="' + ref + '"><v>' + n + '</v></c>';
}

function cellOf(v) {
  if (v && typeof v === 'object' && v.__cell) {
    return { v: v.v, f: !!v.f, img: !!v.img, formula: v.formula || '' };
  }
  if (v == null || v === '') return null;
  return { v: v, f: false, img: false, formula: '' };
}

function gridFrom(matrix) {
  var grid = {};
  matrix.forEach(function (arr, ri) {
    var row = {};
    var has = false;
    var ci;
    for (ci = 0; ci < arr.length; ci++) {
      var spec = cellOf(arr[ci]);
      if (!spec) continue;
      has = true;
      row[ci] = {
        v: spec.v,
        f: spec.f,
        img: spec.img,
        formula: spec.formula,
        ref: context.cotChu_(ci) + (ri + 1)
      };
    }
    if (has) grid[ri + 1] = row;
  });
  return grid;
}

function dongVp(ma, ten, gia) {
  var row = [];
  row[0] = 'Giấy';
  row[1] = ma;
  row[2] = ten;
  row[3] = 'Cái';
  row[4] = gia;
  row[5] = 'https://example.test/' + ma;
  [6, 8, 9, 10, 11, 12, 13].forEach(function (i) {
    row[i] = { __cell: true, v: 1, f: true, formula: '=1+1' };
  });
  row[7] = 1000;
  row[14] = '0893000000001';
  row[15] = 'ma vach';
  row[16] = 12;
  row[17] = 'khong trung';
  row[18] = 'TL';
  row[19] = 'Hop';
  return row;
}

function dongTheoTieuDe(tieuDe, map) {
  var row = tieuDe.map(function () { return ''; });
  Object.keys(map).forEach(function (k) {
    var idx = -1;
    tieuDe.forEach(function (ten, i) {
      if (context.chuanTieuDe_(ten) === context.chuanTieuDe_(k)) idx = i;
    });
    if (idx < 0) throw new Error('thieu cot ' + k);
    row[idx] = map[k];
  });
  return row;
}

function moDayDu() {
  var dm = context.timCauHinh_(DM);
  var grids = {};
  grids[DM] = gridFrom([
    dm.tieuDe,
    dongVp('VP001', 'But', 12000),
    dongVp('VP002', 'Giay', 8000),
    dongVp('VP003', 'Keo', 15000)
  ]);
  function tabKhoa(ten, banDo) {
    var cfg = context.timCauHinh_(ten);
    grids[ten] = gridFrom([cfg.tieuDe].concat(banDo));
  }
  tabKhoa('Hóa Đơn Đầu Vào', [
    dongTheoTieuDe(context.timCauHinh_('Hóa Đơn Đầu Vào').tieuDe, { 'Số Hóa Đơn': 'HDV1', 'Mã SP': 'VP001', 'Số Lượng': 2 })
  ]);
  tabKhoa('Hóa Đơn Đầu Ra', [
    dongTheoTieuDe(context.timCauHinh_('Hóa Đơn Đầu Ra').tieuDe, { 'Số Hóa Đơn': 'HDR1', 'Mã SP': 'VP001', 'Số Lượng': 1 })
  ]);
  tabKhoa('Quản Lý Nhóm', [
    dongTheoTieuDe(context.timCauHinh_('Quản Lý Nhóm').tieuDe, { 'Tên Nhóm Hàng': 'Giấy' })
  ]);
  tabKhoa('LIST KHACH HANG', [
    dongTheoTieuDe(context.timCauHinh_('LIST KHACH HANG').tieuDe, { 'Khách hàng': 'Khach A', 'Mã số thuế': '0101234567' }),
    dongTheoTieuDe(context.timCauHinh_('LIST KHACH HANG').tieuDe, { 'Khách hàng': 'Khach Khong MST' })
  ]);
  var cs = context.timCauHinh_('Chính Sách Đối Tác');
  grids['Chính Sách Đối Tác'] = gridFrom([
    ['Chinh sach doi tac'],
    ['Khong phai header'],
    cs.tieuDe,
    dongTheoTieuDe(cs.tieuDe, { 'Mã Đối Tác': 'DT01', 'Tên Khách Hàng / Đơn Vị': 'Cong ty A' })
  ]);
  tabKhoa('Lịch Sử Xuất Kho', [
    dongTheoTieuDe(context.timCauHinh_('Lịch Sử Xuất Kho').tieuDe, { 'Số Phiếu / Mã Đơn': 'PX001' })
  ]);
  grids['Đơn Đặt Hàng'] = gridFrom([['VAN PHAT', 'Phieu giao']]);
  var model = context.moHinhTuGrid_(context.SHEET_NAMES.slice(), grids);
  if (model.loi.length) throw new Error(model.loi.join(' || '));
  return model;
}

function datCot(model, tab, khoa, tenCot, value) {
  var t = model.sheets[tab];
  var idx = t.col[context.chuanTieuDe_(tenCot)];
  if (idx == null) throw new Error('khong co cot ' + tenCot);
  var hang = t.rows[khoa];
  if (!hang) throw new Error('khong co khoa ' + khoa);
  if (!hang.cells[idx]) {
    hang.cells[idx] = { v: value, f: false, img: false, formula: '', ref: context.cotChu_(idx) + hang.row };
  } else {
    hang.cells[idx].v = value;
    hang.cells[idx].f = false;
    hang.cells[idx].img = false;
  }
  return idx;
}

function ghiCot(plan, tab, khoa, col) {
  return (plan.ghiSheet || []).filter(function (o) {
    return o.tab === tab && o.khoa === khoa && o.col === col;
  });
}

function themNhom(model, ten, row) {
  var tab = model.sheets['Quản Lý Nhóm'];
  var idx = tab.col[context.chuanTieuDe_('Tên Nhóm Hàng')];
  tab.rows[ten] = {
    row: row,
    cells: {}
  };
  tab.rows[ten].cells[idx] = { v: ten, f: false, img: false, formula: '', ref: context.cotChu_(idx) + row };
}

function dmXml(opt) {
  opt = opt || {};
  var titles = context.timCauHinh_(DM).tieuDe.slice();
  var head = [];
  titles.forEach(function (ten, i) {
    if (opt.boCot && opt.boCot[i]) return;
    var text = ten;
    if (i === 18 && opt.sTen != null) text = opt.sTen;
    if (i === 19 && opt.tTen != null) text = opt.tTen;
    head.push(cellInline(context.cotChu_(i) + '1', text));
  });
  var codes = opt.codes || ['VP001', 'VP002', 'VP003'];
  var rows = ['<row r="1">' + head.join('') + '</row>'];
  codes.forEach(function (code, n) {
    var row = n + 2;
    var gia = opt.gia && Object.prototype.hasOwnProperty.call(opt.gia, code) ? opt.gia[code] : (12000 + n);
    var body = [cellInline('B' + row, code), cellInline('C' + row, (opt.ten && opt.ten[code]) || code)];
    if (gia !== null && gia !== '') body.push(cellNum('E' + row, gia));
    var s = opt.s && Object.prototype.hasOwnProperty.call(opt.s, code) ? opt.s[code] : 'TL';
    var t = opt.t && Object.prototype.hasOwnProperty.call(opt.t, code) ? opt.t[code] : 'Cai';
    if (s !== '') body.push(cellInline('S' + row, s, opt.styleS));
    if (t !== '') body.push(cellInline('T' + row, t));
    if (opt.q && opt.q[code]) body.push(cellInline('Q' + row, opt.q[code]));
    if (opt.extra && opt.extra[code]) body.push(opt.extra[code]);
    rows.push('<row r="' + row + '">' + body.join('') + '</row>');
  });
  return '<worksheet><sheetData>' + rows.join('') + '</sheetData></worksheet>';
}

function filesVoiDm(dm, names) {
  names = names || context.SHEET_NAMES.slice();
  var sheetsXml = names.map(function (n, i) {
    return '<sheet name="' + xmlEscape(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
  }).join('');
  var rels = names.map(function (n, i) {
    return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
  }).join('');
  var files = {
    'xl/workbook.xml': '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheetsXml + '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships>' + rels + '</Relationships>'
  };
  var dmIndex = names.indexOf(DM);
  files['xl/worksheets/sheet' + (dmIndex + 1) + '.xml'] = dm;
  return files;
}

function blobPk(files) {
  return {
    getBytes: function () { return { length: 32, 0: 0x50, 1: 0x4B }; },
    _files: files
  };
}

function giaMacDinh() {
  return { VP001: 12000, VP002: 8000, VP003: 15000 };
}

function depsCoBan(opt) {
  opt = opt || {};
  var props = Object.assign({}, opt.props || {});
  var calls = [];
  var sheetLan = 0;
  function mark(ten) { calls.push(ten); }
  var d = {
    calls: calls,
    props: props,
    plan: null,
    snapId: '',
    zipFiles: null,
    excelMeta: function () {
      mark('excelMeta');
      return opt.excelMeta || {
        id: context.EXCEL_ID,
        name: context.EXPECTED_TITLE,
        md5Checksum: 'md5-e',
        modifiedTime: '2026-10-24T05:22:35.000Z',
        version: '9'
      };
    },
    sheetMeta: function () {
      mark('sheetMeta');
      sheetLan++;
      if (opt.sheetMetaSau && sheetLan > 1) return opt.sheetMetaSau;
      return opt.sheetMeta || { id: context.GSHEET_ID, modifiedTime: '2026-10-24T01:13:18.000Z' };
    },
    snapshotMeta: function () {
      mark('snapshotMeta');
      return opt.snapshotMeta || { id: context.BASELINE_BACKUP_ID, md5Checksum: 'md5-snap' };
    },
    taiExcel: function () { mark('taiExcel'); return opt.excelPack; },
    taiSheet: function () { mark('taiSheet'); return opt.sheetMo; },
    taiSnapshot: function () { mark('taiSnapshot'); return opt.nenMo; },
    saoLuu: function () {
      mark('saoLuu');
      return opt.backup || { excelId: 'bak-excel', sheetId: 'bak-sheet', luc: 'x' };
    },
    apDung: function (plan) { mark('apDung'); d.plan = plan; return { ghi: (plan.ghiSheet || []).length }; },
    nhatKy: [],
    ghiNhatKy: function (plan, luc) {
      mark('ghiNhatKy');
      d.nhatKy.push({ plan: plan, luc: luc });
    },
    exportXlsx: function () { mark('export'); return opt.blob || blobPk(opt.filesXuat); },
    unzip: function (blob) { mark('unzip'); return blob._files; },
    zip: function (files) { mark('zip'); d.zipFiles = files; return blobPk(files); },
    updateExcel: function () {
      mark('updateExcel');
      return opt.after || {
        id: context.EXCEL_ID,
        name: context.EXPECTED_TITLE,
        md5Checksum: 'md5-moi',
        modifiedTime: '2026-10-24T06:00:00.000Z',
        version: '10'
      };
    },
    capNhatSnapshot: function (blob, snapId) { mark('snapshot'); d.snapId = snapId; },
    getProp: function (k) { return props[k] || ''; },
    setProp: function (k, v) { props[k] = String(v); },
    log: function () { mark('log'); },
    isDryRun: function () { return !!opt.dryProp; },
    tryLock: function () { mark('tryLock'); return opt.lock === undefined ? true : opt.lock; },
    releaseLock: function () { mark('releaseLock'); }
  };
  return d;
}

function taoSheetNho(name, values, formulas) {
  var data = values.map(function (r) { return r.slice(); });
  var forms = (formulas || values.map(function (r) { return r.map(function () { return ''; }); })).map(function (r) { return r.slice(); });
  var sh = {
    _deleted: [],
    getName: function () { return name; },
    getLastRow: function () {
      var i;
      var j;
      for (i = data.length - 1; i >= 0; i--) {
        for (j = 0; j < (data[i] || []).length; j++) {
          if (data[i][j] !== '' && data[i][j] != null) return i + 1;
        }
        for (j = 0; j < (forms[i] || []).length; j++) if (forms[i][j]) return i + 1;
      }
      return 0;
    },
    getLastColumn: function () {
      var m = 0;
      var i;
      for (i = 0; i < data.length; i++) if ((data[i] || []).length > m) m = data[i].length;
      return m;
    },
    deleteRow: function (r) {
      sh._deleted.push(r);
      data.splice(r - 1, 1);
      forms.splice(r - 1, 1);
    },
    insertRowBefore: function (r) {
      sh._inserted = sh._inserted || [];
      sh._inserted.push(r);
      data.splice(r - 1, 0, []);
      forms.splice(r - 1, 0, []);
    },
    getRange: function (r, c, numRows, numCols) {
      if (numRows == null) {
        return {
          getFormula: function () { return (forms[r - 1] && forms[r - 1][c - 1]) || ''; },
          getValue: function () { return data[r - 1] ? data[r - 1][c - 1] : ''; },
          setValue: function (v) {
            while (data.length < r) data.push([]);
            while (forms.length < r) forms.push([]);
            data[r - 1][c - 1] = v;
          },
          setFormula: function (f) {
            while (data.length < r) data.push([]);
            while (forms.length < r) forms.push([]);
            forms[r - 1][c - 1] = f;
          }
        };
      }
      return {
        getValues: function () {
          var out = [];
          var i;
          var j;
          for (i = 0; i < numRows; i++) {
            var row = [];
            for (j = 0; j < numCols; j++) {
              row.push(data[r - 1 + i] && data[r - 1 + i][c - 1 + j] != null ? data[r - 1 + i][c - 1 + j] : '');
            }
            out.push(row);
          }
          return out;
        },
        getFormulas: function () {
          var out = [];
          var i;
          var j;
          for (i = 0; i < numRows; i++) {
            var row = [];
            for (j = 0; j < numCols; j++) {
              row.push((forms[r - 1 + i] && forms[r - 1 + i][c - 1 + j]) || '');
            }
            out.push(row);
          }
          return out;
        },
        setValues: function (vals) {
          var i;
          var j;
          for (i = 0; i < vals.length; i++) {
            while (data.length < r + i) data.push([]);
            for (j = 0; j < vals[i].length; j++) data[r - 1 + i][c - 1 + j] = vals[i][j];
          }
        }
      };
    },
    _data: data,
    _forms: forms
  };
  return sh;
}

test('chuẩn hóa tiêu đề, giá trị và quyết định ô', function () {
  assert.equal(context.chuanTieuDe_('Đơn Giá (Gồm VAT 8%)'), 'don gia (gom vat 8%)');
  assert.equal(context.chuanTieuDe_('Độ trùng tên (%)'), context.chuanTieuDe_('do trung ten (%)'));
  assert.equal(context.chuanTieuDe_('Đơn Giá\n(Gồm VAT 8%)'), context.chuanTieuDe_(GIA));
  assert.equal(context.chuanGiaTri_('12000.00'), '12000');
  assert.equal(context.chuanGiaTri_(12000), '12000');
  assert.equal(context.cungGiaTri_(12000, '12000.00'), true);
  assert.equal(context.chuanGiaTri_('0101234567'), '0101234567');
  assert.equal(context.cungGiaTri_('010', '10'), false);
  assert.equal(context.quyetDinhO_(100, 100, 100), 'giu');
  assert.equal(context.quyetDinhO_(100, 200, 100), 'excel');
  assert.equal(context.quyetDinhO_(100, 100, 200), 'sheet');
  assert.equal(context.quyetDinhO_(100, 200, 200), 'giu');
  assert.equal(context.quyetDinhO_(100, 200, 300), 'xung-dot');
  assert.equal(context.dieuChinhCongThuc_('=A2+B2', 2, 3), '=A3+B3');
  assert.equal(context.dieuChinhCongThuc_('=A$2+B2', 2, 3), '=A$2+B3');
  assert.equal(context.dieuChinhCongThuc_('=$A$2', 2, 5), '=$A$2');
  assert.equal(context.dieuChinhCongThuc_('=AA10', 10, 12), '=AA12');
});

test('lịch 30 phút bỏ đúng hai khung, chạy ngoài 7–21h', function () {
  var logic = fs.readFileSync(path.join(root, 'Logic.gs'), 'utf8');
  assert.equal(logic.includes('15 phút'), false);
  assert.match(logic, /30 phút/);
  function chay(gio, phut) {
    return context.quyetDinhLich15_(lucSaigon(2026, 10, 24, gio, phut)).chay;
  }
  assert.equal(chay(8, 4), true);
  assert.equal(chay(8, 5), false);
  assert.equal(chay(8, 15), false);
  assert.equal(chay(8, 25), false);
  assert.equal(chay(8, 40), false);
  assert.equal(chay(8, 41), true);
  assert.equal(chay(8, 30), false);
  assert.equal(chay(9, 0), true);
  assert.equal(chay(14, 5), false);
  assert.equal(chay(14, 20), false);
  assert.equal(chay(14, 25), false);
  assert.equal(chay(14, 40), false);
  assert.equal(chay(14, 41), true);
  assert.equal(chay(23, 0), true);
  assert.match(context.quyetDinhLich15_(lucSaigon(2026, 10, 24, 8, 15)).lyDo, /8:05–8:40/);
  assert.match(context.quyetDinhLich15_(lucSaigon(2026, 10, 24, 14, 20)).lyDo, /14:05–14:40/);
});

test('mô hình đủ 13 tab, khóa MST giữ số 0, chính sách lấy header dòng 3', function () {
  var m = moDayDu();
  assert.equal(m.sheetNames.length, 13);
  assert.deepEqual(m.sheetNames, context.SHEET_NAMES);
  assert.ok(m.sheets['LIST KHACH HANG'].rows['0101234567']);
  assert.ok(m.sheets['LIST KHACH HANG'].rows['Khach Khong MST']);
  assert.equal(m.sheets['Chính Sách Đối Tác'].headerRow, 3);
  assert.equal(m.sheets[context.TEN_GEMINI].cheDo, 'cam');
  assert.equal(m.sheets['Sổ Kho - Nhập Xuất Tồn'].cheDo, 'cong-thuc');
  var goc = moDayDu();
  var plan = context.gopBaBen_(clone(goc), clone(goc), clone(goc), {});
  assert.equal(plan.ok, true);
  assert.equal(plan.canXuat, false);
  assert.equal(plan.ghiSheet.length, 0);
});

test('hóa đơn trùng khóa được đánh #2 theo thứ tự dòng', function () {
  var cfg = context.timCauHinh_('Hóa Đơn Đầu Vào');
  var grid = gridFrom([
    cfg.tieuDe,
    dongTheoTieuDe(cfg.tieuDe, { 'Số Hóa Đơn': 'HD1', 'Mã SP': 'VP101', 'Số Lượng': 1 }),
    dongTheoTieuDe(cfg.tieuDe, { 'Số Hóa Đơn': 'HD1', 'Mã SP': 'VP101', 'Số Lượng': 4 })
  ]);
  var header = context.timHangTieuDe_(grid, cfg.khoa);
  var rows = context.hangTheoKhoa_(grid, header, cfg);
  assert.ok(rows['HD1|VP101']);
  assert.ok(rows['HD1|VP101#2']);
  assert.equal(rows['HD1|VP101#2'].cells[header.col[context.chuanTieuDe_('Số Lượng')]].v, 4);
});

test('ba bên: excel, sheet, xung đột, công thức, Q–T, giá 0', function () {
  var goc = moDayDu();
  var nen = clone(goc);
  var excel = clone(goc);
  var sheet = clone(goc);
  var cotGia = datCot(excel, DM, 'VP001', GIA, 13000);
  var plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true);
  assert.equal(plan.canXuat, true);
  assert.equal(ghiCot(plan, DM, 'VP001', cotGia).length, 1);
  assert.equal(ghiCot(plan, DM, 'VP001', cotGia)[0].giaTri, 13000);
  assert.equal(plan.xungDot.length, 0);

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  datCot(sheet, DM, 'VP001', GIA, 14000);
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true);
  assert.equal(ghiCot(plan, DM, 'VP001', cotGia).length, 0);
  assert.equal(plan.canXuat, true);
  assert.ok(plan.log.some(function (d) { return d.nguon === 'sheet' && d.khoa === 'VP001'; }));

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  datCot(excel, DM, 'VP001', GIA, 13000);
  datCot(sheet, DM, 'VP001', GIA, 14000);
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true);
  assert.equal(ghiCot(plan, DM, 'VP001', cotGia).length, 0);
  assert.equal(plan.xungDot.length, 1);
  assert.equal(plan.xungDot[0].ketLuan, 'Sheet thắng');
  assert.equal(plan.xungDot[0].sheet, '14000');
  assert.equal(plan.canXuat, true);

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  datCot(excel, DM, 'VP001', GIA, 13000);
  datCot(sheet, DM, 'VP001', GIA, 13000);
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(ghiCot(plan, DM, 'VP001', cotGia).length, 0);
  assert.equal(plan.xungDot.length, 0);

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  var cotTen = datCot(excel, DM, 'VP002', TEN, 'Giay moi');
  excel.sheets[DM].rows.VP002.cells[cotTen].f = true;
  excel.sheets[DM].rows.VP002.cells[cotTen].formula = '=IMAGE("x")';
  excel.sheets[DM].rows.VP002.cells[cotTen].img = true;
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(ghiCot(plan, DM, 'VP002', cotTen).length, 0);

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  var cotVon = datCot(excel, DM, 'VP001', 'Hóa Đơn VÀO (Giá Vốn BQ, Có VAT 8%)', 2500);
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(ghiCot(plan, DM, 'VP001', cotVon)[0].giaTri, 2500);

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  datCot(excel, DM, 'VP001', 'Tổng Nhập', 99);
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ghiSheet.length, 0);
  assert.equal(plan.canXuat, false);

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  datCot(excel, DM, 'VP001', 'Thương Hiệu', 'KHAC');
  datCot(sheet, DM, 'VP001', 'Quy Cách', 'Thung');
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ghiSheet.length, 0);
  assert.equal(plan.canXuat, false);
  assert.ok(!JSON.stringify(plan).includes('KHAC') || plan.ghiSheet.length === 0);

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  datCot(sheet, DM, 'VP001', GIA, 0);
  datCot(sheet, DM, 'VP002', GIA, '');
  datCot(sheet, DM, 'VP003', TEN, 'Keo moi');
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true);
  assert.equal(plan.dung, false);
  assert.equal(/sẽ đè giá thật/.test(plan.lyDo), false);
  assert.equal(ghiCot(plan, DM, 'VP001', cotGia)[0].giaTri, 12000);
  assert.equal(ghiCot(plan, DM, 'VP001', cotGia)[0].nguon, 'giu-gia');
  assert.equal(ghiCot(plan, DM, 'VP002', cotGia)[0].giaTri, 8000);
  assert.ok(plan.log.some(function (d) { return d.khoa === 'VP003' && d.nguon === 'sheet' && d.moi === 'Keo moi'; }));

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  datCot(excel, DM, 'VP001', GIA, 0);
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true);
  assert.equal(ghiCot(plan, DM, 'VP001', cotGia).length, 0);
  assert.ok(plan.log.some(function (d) {
    return d.khoa === 'VP001' && d.nguon === 'giu-gia' && d.ghiChu.indexOf('giá 0/trống không đè giá thật') >= 0;
  }));
  assert.equal(plan.canXuat, true);
});

test('giá chữ Việt Nam là số, không chặn lượt', function () {
  assert.equal(context.phanTichGia_('45.000 đ'), 45000);
  assert.equal(context.phanTichGia_('45.000'), 45000);
  assert.equal(context.phanTichGia_('45,000'), 45000);
  assert.equal(context.phanTichGia_('45000đ'), 45000);
  assert.equal(context.phanTichGia_('12.000 đ'), 12000);
  assert.equal(context.phanTichGia_('1.234.567'), 1234567);
  assert.equal(context.phanTichGia_(45000), 45000);
  assert.equal(context.phanTichGia_(0), null);
  assert.equal(context.phanTichGia_(''), null);
  assert.equal(context.phanTichGia_('0'), null);
  assert.equal(context.phanTichGia_('0 đ'), null);
  assert.equal(context.laGiaThat_('45.000 đ'), true);
  assert.equal(context.laGiaThat_(0), false);

  var goc = moDayDu();
  var nen = clone(goc);
  var excel = clone(goc);
  var sheet = clone(goc);
  datCot(nen, DM, 'VP001', GIA, 45000);
  datCot(excel, DM, 'VP001', GIA, 45000);
  datCot(sheet, DM, 'VP001', GIA, '45.000 đ');
  datCot(nen, DM, 'VP002', GIA, 12000);
  datCot(excel, DM, 'VP002', GIA, 12000);
  datCot(sheet, DM, 'VP002', GIA, '12.000 đ');
  var plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true, plan.lyDo);
  assert.equal(plan.canXuat, false);
  assert.equal(ghiCot(plan, DM, 'VP001', 4).length, 0);
  assert.equal(ghiCot(plan, DM, 'VP002', 4).length, 0);

  ['45.000', '45,000', '45000đ'].forEach(function (chu) {
    nen = clone(goc); excel = clone(goc); sheet = clone(goc);
    datCot(nen, DM, 'VP001', GIA, 45000);
    datCot(excel, DM, 'VP001', GIA, 45000);
    datCot(sheet, DM, 'VP001', GIA, chu);
    plan = context.gopBaBen_(nen, excel, sheet, {});
    assert.equal(plan.ok, true, chu + ' ' + plan.lyDo);
    assert.equal(ghiCot(plan, DM, 'VP001', 4).length, 0);
  });

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  datCot(nen, DM, 'VP001', GIA, 45000);
  datCot(excel, DM, 'VP001', GIA, 45000);
  datCot(sheet, DM, 'VP001', GIA, '12.000 đ');
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true, plan.lyDo);
  assert.equal(plan.canXuat, true);
  assert.ok(plan.log.some(function (d) { return d.khoa === 'VP001' && d.nguon === 'sheet' && d.moi === '12000'; }));

  var cu = context.catalogTuExcel_(moDayDu());
  var moi = clone(cu);
  moi.items.VP001.price = '45.000 đ';
  moi.items.VP002.price = '12.000 đ';
  var kiem = context.kiemTraXuat_(moi, cu);
  assert.equal(kiem.ok, true, kiem.errs.join(' | '));
});

test('Hóa Đơn Đầu Vào đồng bộ theo khóa, không theo số dòng', function () {
  function gan(model) {
    var tab = model.sheets['Hóa Đơn Đầu Vào'];
    var soIdx = tab.col[context.chuanTieuDe_('Số Hóa Đơn')];
    var maIdx = tab.col[context.chuanTieuDe_('Mã SP')];
    tab.rows['HDV9|VP001'] = { row: 370, cells: {} };
    tab.rows['HDV9|VP001'].cells[soIdx] = { v: 'HDV9', f: false, img: false, formula: '', ref: 'B370' };
    tab.rows['HDV9|VP001'].cells[maIdx] = { v: 'VP001', f: false, img: false, formula: '', ref: 'G370' };
  }
  var goc = moDayDu();
  var sheet = clone(goc);
  gan(sheet);
  var plan = context.gopBaBen_(clone(goc), clone(goc), sheet, {});
  assert.equal(plan.ok, true, plan.lyDo);
  assert.equal(plan.xoaDong.some(function (d) { return d.khoa === 'HDV9|VP001'; }), false);
  assert.ok(plan.log.some(function (d) {
    return d.tab === 'Hóa Đơn Đầu Vào' && d.khoa === 'HDV9|VP001' && d.ghiChu.indexOf('thêm dòng từ Sheet') >= 0;
  }));
  assert.equal(plan.canXuat, true);

  var nen = clone(goc);
  var sheet2 = clone(goc);
  gan(nen);
  gan(sheet2);
  plan = context.gopBaBen_(nen, clone(goc), sheet2, {});
  assert.equal(plan.ok, true, plan.lyDo);
  assert.ok(plan.xoaDong.some(function (d) { return d.tab === 'Hóa Đơn Đầu Vào' && d.khoa === 'HDV9|VP001'; }));
});

test('lượt đầu dayExcel đẩy giá Excel lên Sheet, không lấy Sheet cũ đè', function () {
  var goc = moDayDu();
  var excel = clone(goc);
  var sheet = clone(goc);
  datCot(excel, DM, 'VP001', GIA, 13000);
  datCot(sheet, DM, 'VP001', GIA, 11111);
  datCot(excel, DM, 'VP002', TEN, 'Giay 1222');
  var plan = context.gopBaBen_(excel, excel, sheet, { dayExcel: true });
  assert.equal(plan.ok, true);
  var gia = ghiCot(plan, DM, 'VP001', 4);
  assert.equal(gia.length, 1);
  assert.equal(gia[0].giaTri, 13000);
  var ten = ghiCot(plan, DM, 'VP002', 2);
  assert.equal(ten.length, 1);
  assert.equal(ten[0].giaTri, 'Giay 1222');
  assert.equal(plan.xungDot.length, 0);
});

test('xóa dòng: dưới ngưỡng thì xóa, quá ngưỡng thì dừng, Sheet xóa mã VP thì giữ', function () {
  var goc = moDayDu();
  var nen = clone(goc);
  var excel = clone(goc);
  var sheet = clone(goc);
  themNhom(nen, 'Nhom A', 20);
  themNhom(sheet, 'Nhom A', 20);
  themNhom(nen, 'Nhom B', 21);
  themNhom(sheet, 'Nhom B', 21);
  var plan = context.gopBaBen_(nen, excel, sheet, { nguong: 10 });
  assert.equal(plan.ok, true);
  assert.equal(plan.soXoa, 2);
  assert.ok(plan.xoaDong.every(function (d) { return d.tab === 'Quản Lý Nhóm'; }));

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  var i;
  for (i = 1; i <= 11; i++) {
    themNhom(nen, 'Nhom ' + i, 30 + i);
    themNhom(sheet, 'Nhom ' + i, 30 + i);
  }
  plan = context.gopBaBen_(nen, excel, sheet, { nguong: 10 });
  assert.equal(plan.ok, false);
  assert.match(plan.lyDo, /xóa quá nhiều dòng/);
  assert.equal(plan.ghiSheet.length, 0);
  assert.equal(plan.xoaDong.length, 0);
  assert.equal(plan.canXuat, false);

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  delete sheet.sheets[DM].rows.VP003;
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true);
  assert.equal(plan.soXoa, 0);
  assert.ok(plan.xungDot.some(function (d) { return d.khoa === 'VP003' && /giữ mã/.test(d.ketLuan); }));
  // Hồi quy VP391 (18/11/2026): Sheet xóa mã, Excel còn → không được thêm lại dòng vào Sheet,
  // vì Mã SP là công thức theo số dòng nên dòng thêm mang mã mới và bị nhân bản mỗi lượt.
  assert.equal(plan.themDong.filter(function (d) { return d.tab === DM; }).length, 0);

  plan = context.gopBaBen_(nen, excel, sheet, { nguong: 0 });
  assert.equal(plan.ok, false);
  assert.match(plan.lyDo, /xóa quá nhiều dòng/);

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  delete excel.sheets[DM].rows.VP002;
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, false);
  assert.match(plan.lyDo, /mã VP không liên tục/);
  assert.equal(plan.ghiSheet.length, 0);

  nen = clone(goc); excel = clone(goc); sheet = clone(goc);
  delete excel.sheets[DM].rows.VP003;
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true);
  assert.equal(plan.soXoa, 1);
  assert.equal(plan.xoaDong[0].khoa, 'VP003');
});

test('lệch tab hoặc lệch vị trí cột thì dừng, không ghi', function () {
  var goc = moDayDu();
  var excel = clone(goc);
  excel.sheetNames = excel.sheetNames.filter(function (n) { return n !== context.TEN_GEMINI; });
  var plan = context.gopBaBen_(clone(goc), excel, clone(goc), {});
  assert.equal(plan.ok, false);
  assert.match(plan.lyDo, /danh sách sheet lệch/);
  assert.equal(plan.lyDo.includes('GEMINI_BI_MAT'), false);
  assert.equal(plan.ghiSheet.length, 0);

  excel = clone(goc);
  var tmp = excel.sheetNames[0];
  excel.sheetNames[0] = excel.sheetNames[1];
  excel.sheetNames[1] = tmp;
  plan = context.gopBaBen_(clone(goc), excel, clone(goc), {});
  assert.equal(plan.ok, false);
  assert.match(plan.lyDo, /danh sách sheet lệch/);

  excel = clone(goc);
  excel.sheets[DM].headers[1] = 'Sai cot';
  plan = context.gopBaBen_(clone(goc), excel, clone(goc), {});
  assert.equal(plan.ok, false);
  assert.match(plan.lyDo, /Mã SP không ở cột B/);
});

test('không đọc tab Gemini và tab công thức', function () {
  var names = context.SHEET_NAMES.slice();
  var files = filesVoiDm(dmXml({ gia: giaMacDinh() }), names);
  var docCam = false;
  var docBaoCao = false;
  names.forEach(function (ten, i) {
    var cfg = context.timCauHinh_(ten);
    var pathXml = 'xl/worksheets/sheet' + (i + 1) + '.xml';
    if (ten === DM) return;
    if (!cfg || cfg.cheDo === 'cam') {
      files[pathXml] = {
        biMat: 'GEMINI_BI_MAT',
        toString: function () { docCam = true; return '<worksheet><sheetData><c r="A1" t="inlineStr"><is><t>GEMINI_BI_MAT</t></is></c></sheetData></worksheet>'; },
        getDataAsString: function () { docCam = true; return this.toString(); }
      };
      return;
    }
    if (cfg.cheDo === 'cong-thuc') {
      files[pathXml] = {
        toString: function () { docBaoCao = true; return '<worksheet/>'; },
        getDataAsString: function () { docBaoCao = true; return '<worksheet/>'; }
      };
      return;
    }
    files[pathXml] = '<worksheet><sheetData></sheetData></worksheet>';
  });
  var model = context.moHinhTuTep_(files);
  assert.equal(docCam, false);
  assert.equal(docBaoCao, false);
  assert.equal(JSON.stringify(model).includes('GEMINI_BI_MAT'), false);
  var plan = context.gopBaBen_(model, model, model, { dayExcel: true });
  assert.equal(JSON.stringify(plan).includes('GEMINI_BI_MAT'), false);
});

test('chép bù Q–T giữ style, không xóa ô trống, giữ phần nhị phân', function () {
  var xuat = dmXml({
    gia: giaMacDinh(),
    s: { VP001: 'TU-SHEET', VP002: 'GIU-S2', VP003: 'TL' },
    q: { VP001: 'xuat-q' },
    styleS: '7',
    extra: { VP001: '<c r="R2"><f>1+1</f><v>9</v></c>' }
  });
  var goc = dmXml({
    gia: giaMacDinh(),
    s: { VP001: 'TL-EXCEL', VP002: '', VP003: 'TL' },
    q: { VP001: 'excel-q' },
    extra: { VP001: '<c r="R2"><f>SUM(A1)</f><v>1</v></c>' }
  });
  var png = { kind: 'bin', n: 1 };
  var mapMoi = filesVoiDm(xuat);
  var mapCu = filesVoiDm(goc);
  mapMoi['xl/media/image1.png'] = png;
  var ket = context.chepBuGiuNhiPhan_(mapMoi, mapCu);
  assert.equal(ket.files['xl/media/image1.png'], png);
  var xml = ket.filesXml['xl/worksheets/sheet2.xml'];
  assert.match(xml, /s="7"/);
  assert.match(xml, /TL-EXCEL/);
  assert.match(xml, /GIU-S2/);
  assert.match(xml, /excel-q/);
  assert.equal(xml.includes('TU-SHEET'), false);
  assert.match(xml, /<f>1\+1<\/f>/);
  assert.equal(context.laXlsxBlob_({ getBytes: function () { return { length: 10, 0: 0x50, 1: 0x4B }; } }, 8), true);
  assert.equal(context.laXlsxBlob_({ getBytes: function () { return { length: 10, 0: 0x00, 1: 0x4B }; } }, 8), false);
});

test('guard xuất giữ câu chặn cũ', function () {
  var gia = giaMacDinh();
  var files = filesVoiDm(dmXml({ gia: gia }));
  var cat = context.catalogTuExcel_(moDayDu());
  var on = context.kiemXuatTuFiles_(files, cat);
  assert.equal(on.ok, true, on.errs.join(' | '));

  var lech = filesVoiDm(dmXml({ gia: gia }), context.SHEET_NAMES.slice().reverse());
  assert.match(context.kiemXuatTuFiles_(lech, cat).errs.join(' '), /danh sách sheet lệch/);

  var gap = filesVoiDm(dmXml({ codes: ['VP001', 'VP003'], gia: gia }));
  assert.match(context.kiemXuatTuFiles_(gap, cat).errs.join(' '), /mã VP không liên tục/);

  var mat = filesVoiDm(dmXml({ gia: gia }));
  var catThem = clone(cat);
  catThem.items.VP004 = { name: 'Them', price: 9000, S: 'TL', T: 'Cai' };
  assert.match(context.kiemXuatTuFiles_(mat, catThem).errs.join(' '), /mất mã so với Excel hiện tại/);

  var zero = filesVoiDm(dmXml({ gia: { VP001: 0, VP002: 8000, VP003: 15000 } }));
  assert.match(context.kiemXuatTuFiles_(zero, cat).errs.join(' '), /giá 0\/trống sẽ đè giá thật/);

  var thieuS = filesVoiDm(dmXml({ gia: gia, sTen: 'Sai' }));
  assert.match(context.kiemXuatTuFiles_(thieuS, cat).errs.join(' '), /thiếu cột Thương Hiệu/);
  var thieuT = filesVoiDm(dmXml({ gia: gia, tTen: '' , boCot: { 19: true } }));
  assert.match(context.kiemXuatTuFiles_(thieuT, cat).errs.join(' '), /thiếu cột Quy Cách/);
});

function maThu_(n) {
  var s = String(n);
  while (s.length < 3) s = '0' + s;
  return 'VP' + s;
}

function dayMa_(tu, den, bo) {
  var tap = {};
  (bo || []).forEach(function (m) { tap[m] = true; });
  var ds = [];
  var i;
  for (i = tu; i <= den; i++) {
    var code = maThu_(i);
    if (!tap[code]) ds.push(code);
  }
  return ds;
}

function catalogMa_(codes, them) {
  var items = {};
  codes.forEach(function (c) {
    items[c] = { name: c, price: 1000, S: 'TL', T: 'Cai' };
  });
  Object.keys(them || {}).forEach(function (c) { items[c] = them[c]; });
  return {
    sheetNames: context.SHEET_NAMES.slice(),
    header: context.timCauHinh_(DM).tieuDe.slice(),
    items: items
  };
}

test('mã bỏ trống cho phép: lỗ cố ý thì qua, lỗ lạ vẫn chặn, VP391 không tính là mất', function () {
  assert.equal(context.MA_BO_TRONG.join(','), [
    'VP391',
    'VP629', 'VP630', 'VP631', 'VP632', 'VP633',
    'VP634', 'VP635', 'VP636', 'VP637', 'VP638', 'VP639'
  ].join(','));
  var bo = context.MA_BO_TRONG.slice();
  var codes = dayMa_(1, 640, bo);
  assert.equal(codes.length, 628);
  assert.equal(codes[0], 'VP001');
  assert.equal(codes[codes.length - 1], 'VP640');
  assert.equal(codes.indexOf('VP391'), -1);
  assert.equal(codes.indexOf('VP629'), -1);
  assert.equal(codes.indexOf('VP639'), -1);
  assert.ok(codes.indexOf('VP627') >= 0);
  assert.ok(codes.indexOf('VP628') >= 0);
  assert.ok(codes.indexOf('VP400') >= 0);

  var dayDu = dayMa_(1, 640, []);
  var nguyen = context.kiemTraXuat_(catalogMa_(dayDu), catalogMa_(dayDu));
  assert.equal(nguyen.ok, true, nguyen.errs.join(' | '));

  var moi = catalogMa_(codes);
  var cu = catalogMa_(codes, {
    VP391: { name: 'Tra bi dao', price: 12000, S: 'TL', T: 'Lon' }
  });
  var kiem = context.kiemTraXuat_(moi, cu);
  assert.equal(kiem.ok, true, kiem.errs.join(' | '));
  assert.equal(kiem.errs.some(function (e) { return /mất mã/.test(e); }), false);
  assert.equal(kiem.errs.some(function (e) { return /không liên tục/.test(e); }), false);
  assert.match(kiem.notes.join(' '), /VP391/);
  assert.match(kiem.notes.join(' '), /VP629/);
  assert.match(kiem.notes.join(' '), /VP639/);

  var tuFile = context.kiemXuatTuFiles_(filesVoiDm(dmXml({ codes: codes })), cu);
  assert.equal(tuFile.ok, true, tuFile.errs.join(' | '));

  var coLo = dayMa_(1, 640, bo.concat(['VP400']));
  var lo = context.kiemTraXuat_(catalogMa_(coLo), catalogMa_(coLo));
  assert.equal(lo.ok, false);
  assert.match(lo.errs.join(' '), /mã VP không liên tục/);
  assert.match(lo.errs.join(' '), /VP400/);
  assert.equal(/VP391/.test(lo.errs.join(' ')), false);
  assert.equal(/VP629/.test(lo.errs.join(' ')), false);

  var moiMat = catalogMa_(codes);
  var cuMat = catalogMa_(codes, {
    VP391: { name: 'Tra bi dao', price: 12000, S: 'TL', T: 'Lon' },
    VP641: { name: 'Ma la', price: 9000, S: 'TL', T: 'Cai' }
  });
  var mat = context.kiemTraXuat_(moiMat, cuMat);
  assert.equal(mat.ok, false);
  var dongMat = mat.errs.filter(function (e) { return /mất mã so với Excel hiện tại/.test(e); }).join(' ');
  assert.match(dongMat, /VP641/);
  assert.equal(/VP391/.test(dongMat), false);
  assert.equal(mat.errs.some(function (e) { return /không liên tục/.test(e); }), false);

  var cuGia = catalogMa_(codes);
  var moiGia = catalogMa_(codes);
  cuGia.items.VP452.price = 10000;
  moiGia.items.VP452.price = 0;
  cuGia.items.VP453.price = 9000;
  moiGia.items.VP453.price = '';
  var chanGia = context.kiemTraXuat_(moiGia, cuGia);
  assert.equal(chanGia.ok, false);
  assert.match(chanGia.errs.join(' '), /giá 0\/trống sẽ đè giá thật/);
  assert.match(chanGia.errs.join(' '), /VP452/);
  assert.match(chanGia.errs.join(' '), /VP453/);
  assert.equal(chanGia.errs.some(function (e) { return /không liên tục|mất mã/.test(e); }), false);
});

test('ketDung_ ghi lý do dừng vào SYNC_Log, dry-run thì không ghi', function () {
  var tabs = {};
  var ss = {
    getSheetByName: function (n) { return tabs[n] || null; },
    insertSheet: function (n) {
      tabs[n] = taoSheetNho(n, [], []);
      return tabs[n];
    }
  };
  var props = {};
  var deps = {
    props: props,
    setProp: function (k, v) { props[k] = String(v); },
    log: function () {},
    ghiNhatKy: function (plan, luc) { context.ghiNhatKy_(ss, plan, luc); }
  };
  var lyDo = 'đã ghi Sheet nhưng chưa ghi Excel: mã VP không liên tục: 628 mã, cuối VP640 || mất mã so với Excel hiện tại (1): VP391';
  var kq = context.ketDung_(deps, lyDo, 'KHONG_GHI', { now: lucSaigon(2026, 11, 18, 15, 10) });
  assert.equal(kq.ok, false);
  assert.equal(kq.ghi, false);
  assert.match(props.LAST_GUARD_JSON, /628 mã, cuối VP640/);
  assert.match(props.LAST_RUN_JSON, /KHONG_GHI/);
  var text = JSON.stringify(tabs[context.TEN_LOG]._data);
  assert.match(text, /"dung"/);
  assert.match(text, /628 mã, cuối VP640/);
  assert.match(text, /VP391/);
  assert.match(text, /2026-11-18 15:10:00/);
  assert.equal(text.includes('GEMINI_BI_MAT'), false);

  var dry = { goi: false, setProp: function () {}, log: function () {}, ghiNhatKy: function () { dry.goi = true; } };
  context.ketDung_(dry, 'Excel id/tên sai', null, { boQuaNhatKy: true, now: lucSaigon(2026, 11, 18, 15, 10) });
  assert.equal(dry.goi, false);
});

test('cảnh báo một lần mỗi lý do, xóa khi lượt OK, lỗi lượt cũng ghi', function () {
  var tabs = {};
  var ss = {
    getSheetByName: function (n) { return tabs[n] || null; },
    insertSheet: function (n) {
      tabs[n] = taoSheetNho(n, [], []);
      return tabs[n];
    }
  };
  var props = {};
  var deps = {
    getProp: function (k) { return props[k] || ''; },
    setProp: function (k, v) { props[k] = String(v); },
    log: function () {},
    ghiNhatKy: function () {},
    ghiCanhBao: function (dong) { context.ghiDongCanhBao_(ss, dong); },
    ghiLanChayOk: function (luc) {
      context.ghiNhatKy_(ss, {
        log: [{ tab: '', khoa: '', cot: '', o: '', nguon: 'ok', cu: '', moi: luc, ghiChu: 'lan chay OK gan nhat' }],
        xungDot: []
      }, luc);
    }
  };
  var now = lucSaigon(2026, 12, 4, 8, 9);
  context.ketDung_(deps, 'guard A', 'KHONG_GHI', { now: now });
  context.ketDung_(deps, 'guard A', 'KHONG_GHI', { now: now });
  context.ketDung_(deps, '  guard   A  ', 'KHONG_GHI', { now: now });
  var bang = tabs[context.TEN_CANH_BAO]._data;
  assert.equal(bang.length, 2);
  assert.equal(bang[0].join('|'), context.COT_CANH_BAO.join('|'));
  assert.equal(bang[1][0], '2026-12-04 08:09:00');
  assert.equal(bang[1][1], 'guard A');
  assert.equal(bang[1][2], 'MỚI');
  var da = JSON.parse(props[context.PROP_CANH_BAO_LY_DO]);
  assert.deepEqual(da, ['guard A']);

  context.ketDung_(deps, 'guard B', 'KHONG_GHI', { now: now });
  assert.equal(tabs[context.TEN_CANH_BAO]._data.length, 3);
  assert.equal(tabs[context.TEN_CANH_BAO]._data[2][1], 'guard B');
  assert.equal(tabs[context.TEN_CANH_BAO]._data[2][2], 'MỚI');

  var luc = context.danhDauLanChayOk_(deps, now);
  assert.equal(luc, '2026-12-04 08:09:00');
  assert.equal(props[context.PROP_LAN_CHAY_OK], luc);
  assert.equal(props[context.PROP_CANH_BAO_LY_DO], '');
  assert.match(JSON.stringify(tabs[context.TEN_LOG]._data), /lan chay OK gan nhat/);
  assert.match(JSON.stringify(tabs[context.TEN_LOG]._data), /2026-12-04 08:09:00/);

  context.ketDung_(deps, 'guard A', 'KHONG_GHI', { now: now });
  assert.equal(tabs[context.TEN_CANH_BAO]._data.length, 4);

  var truoc = tabs[context.TEN_CANH_BAO]._data.length;
  var dryProps = {};
  context.ketDung_({
    getProp: function (k) { return dryProps[k] || ''; },
    setProp: function (k, v) { dryProps[k] = String(v); },
    ghiCanhBao: function () { throw new Error('dry-run không được ghi cảnh báo'); },
    ghiNhatKy: function () { throw new Error('dry-run không được ghi nhật ký'); }
  }, 'guard C', 'KHONG_GHI', { boQuaNhatKy: true, now: now });
  assert.equal(tabs[context.TEN_CANH_BAO]._data.length, truoc);
  assert.equal(dryProps[context.PROP_CANH_BAO_LY_DO] || '', '');

  var boomRows = [];
  var boom = depsCoBan({
    props: { LAST_EXCEL_MD5: 'cu' }
  });
  boom.taiExcel = function () { boom.calls.push('taiExcel'); throw new Error('dut mang'); };
  boom.ghiCanhBao = function (dong) { boomRows.push(dong); };
  assert.throws(function () {
    context.dongBoVong_(boom, { boQuaLich: true, minBytes: 1, now: now });
  }, /dut mang/);
  assert.throws(function () {
    context.dongBoVong_(boom, { boQuaLich: true, minBytes: 1, now: now });
  }, /dut mang/);
  assert.equal(boomRows.length, 1);
  assert.match(boomRows[0].lyDo, /lỗi lượt chạy: dut mang/);
  assert.equal(boomRows[0].trangThai, 'MỚI');
  context.danhDauLanChayOk_(boom, now);
  assert.equal(boom.props[context.PROP_CANH_BAO_LY_DO], '');
  assert.equal(boom.props[context.PROP_LAN_CHAY_OK], '2026-12-04 08:09:00');
  assert.throws(function () {
    context.dongBoVong_(boom, { boQuaLich: true, minBytes: 1, now: now });
  }, /dut mang/);
  assert.equal(boomRows.length, 2);
});

test('vòng: khóa, khung cấm, dry-run, thứ tự ghi, không đè snapshot nền', function () {
  var goc = moDayDu();
  var excel = clone(goc);
  var sheet = clone(goc);
  datCot(excel, DM, 'VP002', TEN, 'Giay 1222');
  var files = filesVoiDm(dmXml({ gia: giaMacDinh(), s: { VP001: 'TL-EXCEL', VP002: 'TL', VP003: 'TL' } }));
  var filesXuat = filesVoiDm(dmXml({
    gia: giaMacDinh(),
    s: { VP001: 'TU-SHEET', VP002: 'TL', VP003: 'TL' },
    styleS: '7'
  }));
  var pack = { moHinh: excel, files: files };

  var khoa = depsCoBan({ excelPack: pack, sheetMo: sheet, nenMo: clone(goc), lock: false });
  var kq = context.dongBoVong_(khoa, { boQuaLich: true, now: lucSaigon(2026, 10, 24, 9, 0) });
  assert.equal(kq.skipped, true);
  assert.equal(khoa.calls.includes('excelMeta'), false);
  assert.equal(khoa.calls.includes('tryLock'), true);

  var den = depsCoBan({ excelPack: pack, sheetMo: sheet, nenMo: clone(goc) });
  den.excelMeta = function () { throw new Error('khong duoc goi Drive'); };
  kq = context.dongBoVong_(den, { now: lucSaigon(2026, 10, 24, 8, 15) });
  assert.equal(kq.skipped, true);
  assert.match(kq.lyDo, /8:05–8:40/);
  assert.equal(den.calls.includes('tryLock'), false);

  var toi = depsCoBan({
    excelPack: pack,
    sheetMo: sheet,
    nenMo: clone(goc),
    props: { LAST_EXCEL_MD5: 'md5-e', LAST_EXCEL_MODIFIED_TIME: '2026-10-24T05:22:35.000Z', LAST_SHEET_MODIFIED_TIME: '2026-10-24T01:13:18.000Z' }
  });
  kq = context.dongBoVong_(toi, { now: lucSaigon(2026, 10, 24, 23, 0), minBytes: 1 });
  assert.equal(kq.skipped, true);
  assert.match(kq.lyDo, /không đổi/);
  assert.equal(toi.calls.includes('tryLock'), true);
  assert.equal(toi.calls.includes('taiExcel'), false);
  assert.equal(context.dongBoVong_(depsCoBan({
    excelPack: pack,
    sheetMo: sheet,
    props: { LAST_EXCEL_MD5: 'md5-e', LAST_EXCEL_MODIFIED_TIME: '2026-10-24T05:22:35.000Z', LAST_SHEET_MODIFIED_TIME: '2026-10-24T01:13:18.000Z' }
  }), { now: lucSaigon(2026, 10, 24, 8, 30), minBytes: 1 }).skipped, true);

  var dry = depsCoBan({ excelPack: pack, sheetMo: sheet, nenMo: clone(goc), filesXuat: filesXuat });
  kq = context.dongBoVong_(dry, { boQuaLich: true, dryRun: true, minBytes: 1, now: lucSaigon(2026, 10, 24, 9, 0) });
  assert.equal(kq.muc, 'DRY_RUN');
  assert.equal(kq.ghi, false);
  assert.ok(kq.soGhiSheet > 0);
  assert.equal(dry.calls.includes('saoLuu'), false);
  assert.equal(dry.calls.includes('apDung'), false);
  assert.equal(dry.calls.includes('updateExcel'), false);
  assert.equal(dry.calls.includes('ghiNhatKy'), false);

  var propDry = depsCoBan({ excelPack: pack, sheetMo: sheet, nenMo: clone(goc), dryProp: true, filesXuat: filesXuat });
  kq = context.dongBoVong_(propDry, { boQuaLich: true, minBytes: 1 });
  assert.equal(kq.muc, 'DRY_RUN');
  assert.equal(propDry.calls.includes('saoLuu'), false);

  var sai = depsCoBan({
    excelPack: pack,
    excelMeta: { id: 'sai', name: 'khac.xlsx', md5Checksum: 'x' }
  });
  kq = context.dongBoVong_(sai, { boQuaLich: true, minBytes: 1 });
  assert.equal(kq.ok, false);
  assert.match(kq.lyDo, /Excel id/);
  assert.equal(sai.calls.includes('taiExcel'), false);
  assert.equal(sai.calls.includes('updateExcel'), false);
  assert.equal(sai.nhatKy.length, 1);
  assert.equal(sai.nhatKy[0].plan.log[0].nguon, 'dung');
  assert.match(sai.nhatKy[0].plan.log[0].ghiChu, /Excel id/);

  var drySai = depsCoBan({
    excelMeta: { id: 'sai', name: 'khac.xlsx', md5Checksum: 'x' },
    dryProp: true
  });
  kq = context.dongBoVong_(drySai, { boQuaLich: true, dryRun: true, minBytes: 1 });
  assert.equal(kq.ok, false);
  assert.match(kq.lyDo, /Excel id/);
  assert.equal(drySai.calls.includes('ghiNhatKy'), false);

  var xong = depsCoBan({
    excelPack: pack,
    sheetMo: sheet,
    nenMo: clone(goc),
    filesXuat: filesXuat,
    snapshotMeta: { id: context.BASELINE_BACKUP_ID, md5Checksum: 'md5-khac' },
    sheetMetaSau: { id: context.GSHEET_ID, modifiedTime: '2026-10-24T06:05:00.000Z' }
  });
  kq = context.dongBoVong_(xong, { boQuaLich: true, minBytes: 1, now: lucSaigon(2026, 10, 24, 9, 0) });
  assert.equal(kq.ok, true);
  assert.equal(kq.muc, 'DA_GHI');
  assert.equal(kq.ghi, true);
  var thuTu = xong.calls.filter(function (n) { return ['saoLuu', 'apDung', 'ghiNhatKy', 'export', 'updateExcel', 'snapshot'].indexOf(n) >= 0; });
  assert.deepEqual(thuTu, ['apDung', 'ghiNhatKy', 'export', 'updateExcel', 'snapshot']);
  assert.equal(kq.saoLuu, false);
  assert.equal(xong.calls.includes('saoLuu'), false);
  assert.equal(xong.snapId, context.BASELINE_BACKUP_ID);
  assert.equal(xong.props.LAST_EXCEL_MD5, 'md5-moi');
  assert.equal(xong.props.LAST_SHEET_MODIFIED_TIME, '2026-10-24T06:05:00.000Z');
  assert.equal(xong.props.LAST_GUARD_JSON, '');
  assert.match(xong.zipFiles['xl/worksheets/sheet2.xml'], /TL-EXCEL/);
  assert.match(xong.zipFiles['xl/worksheets/sheet2.xml'], /s="7"/);
  assert.equal(xong.calls.includes('releaseLock'), true);
  assert.equal(xong.plan.ghiSheet.some(function (o) { return o.giaTri === 'Giay 1222'; }), true);

  var dau = depsCoBan({
    excelPack: pack,
    sheetMo: sheet,
    filesXuat: filesXuat,
    snapshotMeta: { id: context.BASELINE_BACKUP_ID, md5Checksum: 'md5-e' },
    props: {}
  });
  kq = context.dongBoVong_(dau, { boQuaLich: true, minBytes: 1 });
  assert.equal(kq.dayExcel, true);
  assert.equal(dau.calls.includes('taiSnapshot'), false);
  assert.equal(dau.plan.ghiSheet.some(function (o) { return o.giaTri === 'Giay 1222'; }), true);
  assert.equal(dau.plan.ghiSheet.some(function (o) { return o.giaTri === 'But'; }), false);

  var guard = depsCoBan({
    excelPack: pack,
    sheetMo: sheet,
    nenMo: clone(goc),
    filesXuat: filesVoiDm(dmXml({ gia: { VP001: 0, VP002: 8000, VP003: 15000 } })),
    props: { LAST_EXCEL_MD5: 'cu-md5' }
  });
  kq = context.dongBoVong_(guard, { boQuaLich: true, minBytes: 1 });
  assert.equal(kq.ok, false);
  assert.match(kq.lyDo, /đã ghi Sheet nhưng chưa ghi Excel/);
  assert.match(kq.lyDo, /giá 0\/trống sẽ đè giá thật/);
  assert.equal(guard.calls.includes('saoLuu'), false);
  assert.equal(guard.calls.includes('apDung'), true);
  assert.equal(guard.calls.includes('updateExcel'), false);
  assert.equal(guard.props.LAST_EXCEL_MD5, 'cu-md5');
  assert.ok(guard.nhatKy.some(function (n) {
    return (n.plan.log || []).some(function (d) {
      return d.nguon === 'dung' && /đã ghi Sheet nhưng chưa ghi Excel/.test(d.ghiChu) && /giá 0\/trống sẽ đè giá thật/.test(d.ghiChu);
    });
  }));

  var huy = depsCoBan({ excelPack: { moHinh: excel, files: files }, sheetMo: sheet, nenMo: clone(goc) });
  var lech = clone(excel);
  lech.sheetNames = lech.sheetNames.slice(0, 12);
  huy.taiExcel = function () { huy.calls.push('taiExcel'); return { moHinh: lech, files: files }; };
  kq = context.dongBoVong_(huy, { boQuaLich: true, minBytes: 1 });
  assert.equal(kq.ok, false);
  assert.match(kq.lyDo, /danh sách sheet lệch/);
  assert.equal(huy.calls.includes('saoLuu'), false);
  assert.equal(huy.calls.includes('ghiNhatKy'), true);
  assert.equal(huy.calls.includes('updateExcel'), false);
});

test('áp dụng bỏ ô công thức và chép công thức sang dòng mới', function () {
  var tieuDe = context.timCauHinh_(DM).tieuDe.slice();
  var forms = tieuDe.map(function () { return ''; });
  var dataForms = tieuDe.map(function () { return ''; });
  dataForms[6] = '=A2+B2';
  var sh = taoSheetNho(DM, [tieuDe, dongVp('VP001', 'But', 12000).map(function (v) {
    return v && v.__cell ? v.v : (v || '');
  })], [forms, dataForms]);
  sh._forms[1][2] = '=IMAGE("a")';
  var ss = { getSheetByName: function (ten) { return ten === DM ? sh : null; } };
  var dem = context.apDungKeHoach_(ss, {
    ghiSheet: [{ tab: DM, row: 2, col: 2, giaTri: 'Khong ghi' }],
    themDong: [{ tab: DM, cells: { 1: 'VP004', 2: 'Moi', 4: 9000 } }],
    xoaDong: []
  });
  assert.equal(dem.boQua, 1);
  assert.equal(sh.getRange(2, 3).getValue(), 'But');
  assert.equal(sh._forms[2][6], '=A3+B3');
  var xoa = taoSheetNho('khac', [
    ['a'], ['b'], ['c'], ['d']
  ]);
  context.apDungKeHoach_({ getSheetByName: function () { return xoa; } }, {
    ghiSheet: [],
    themDong: [],
    xoaDong: [{ tab: 'Đơn Đặt Hàng', row: 4 }, { tab: 'Đơn Đặt Hàng', row: 2 }]
  });
  assert.deepEqual(xoa._deleted, [4, 2]);
});

test('thêm dòng từ Excel vào dòng trống sau dữ liệu, không xuống cuối vùng công thức (VP530/531)', function () {
  var tieuDe = context.timCauHinh_(DM).tieuDe.slice();
  var n = tieuDe.length;
  function hang(vals) { var r = []; var i; for (i = 0; i < n; i++) r.push(vals[i] == null ? '' : vals[i]); return r; }
  function fHang(rr, coMa) {
    var f = []; var i; for (i = 0; i < n; i++) f.push('');
    if (coMa) f[1] = '=IF(C' + rr + '="","","VP"&TEXT(ROW()-1,"000"))';
    f[6] = '=IF($B' + rr + '="","",1)';
    return f;
  }
  var data = [tieuDe, hang(['Bút', 'VP001', 'But', 'Cây', 5500]), hang([]), hang([]), hang([]), hang([])];
  var forms = [tieuDe.map(function () { return ''; }), fHang(2, true), fHang(3, true), fHang(4, false), fHang(5, false), fHang(6, false)];
  var sh = taoSheetNho(DM, data, forms);
  assert.equal(sh.getLastRow(), 6);
  var ss = { getSheetByName: function (ten) { return ten === DM ? sh : null; } };
  context.apDungKeHoach_(ss, {
    ghiSheet: [],
    themDong: [
      { tab: DM, khoa: 'VP002', cells: { 0: 'Dụng cụ VP', 2: 'Dập ghim', 3: 'Cái', 4: 500000 } },
      { tab: DM, khoa: 'VP003', cells: { 0: 'Không đưa lên web', 2: 'Phụ thu', 3: 'PT', 4: 500000 } }
    ],
    xoaDong: []
  });
  assert.equal(sh.getRange(3, 3).getValue(), 'Dập ghim');
  assert.match(sh._forms[2][1], /ROW\(\)-1/);
  assert.equal(sh.getRange(4, 3).getValue(), 'Phụ thu');
  assert.match(sh._forms[3][1], /C4/);
  assert.equal(sh.getRange(7, 3).getValue(), '');
});

test('nhật ký bỏ tab Gemini và trigger chỉ gỡ handler đồng bộ', function () {
  var tabs = {};
  var ss = {
    getSheetByName: function (n) { return tabs[n] || null; },
    insertSheet: function (n) {
      tabs[n] = taoSheetNho(n, [], []);
      return tabs[n];
    }
  };
  context.ghiNhatKy_(ss, {
    modifiedExcel: '2026-10-24T05:22:35.000Z',
    modifiedSheet: '2026-10-24T01:13:18.000Z',
    log: [
      { tab: context.TEN_GEMINI, khoa: 'GEMINI_BI_MAT', cot: 'A', o: 'A2', nguon: 'excel', cu: 'cu', moi: 'GEMINI_BI_MAT', ghiChu: '' },
      { tab: DM, khoa: 'VP001', cot: 'Tên', o: 'C2', nguon: 'excel', cu: 'But', moi: 'But moi', ghiChu: '' }
    ],
    xungDot: [
      { tab: context.TEN_GEMINI, khoa: 'GEMINI_BI_MAT', cot: 'A', excel: 'x', sheet: 'y', ketLuan: 'Sheet thắng' },
      { tab: DM, khoa: 'VP001', cot: GIA, o: 'E2', nen: '1', excel: '2', sheet: '3', ketLuan: 'Sheet thắng' }
    ]
  }, '2026-10-24 12:22:00');
  var logText = JSON.stringify(tabs[context.TEN_LOG]._data);
  var xdText = JSON.stringify(tabs[context.TEN_XUNG_DOT]._data);
  assert.equal(logText.includes('GEMINI_BI_MAT'), false);
  assert.match(logText, /VP001/);
  assert.equal(xdText.includes('GEMINI_BI_MAT'), false);
  assert.match(xdText, /Sheet thắng/);
  assert.match(xdText, /2026-10-24T05:22:35/);

  var deleted = [];
  var created = [];
  var triggers = [
    { getHandlerFunction: function () { return 'dongBoHaiChieu'; } },
    { getHandlerFunction: function () { return 'viecKhac'; } }
  ];
  context.ScriptApp = {
    getProjectTriggers: function () { return triggers.slice(); },
    deleteTrigger: function (t) { deleted.push(t.getHandlerFunction()); },
    newTrigger: function (name) {
      return {
        timeBased: function () {
          return { everyMinutes: function (n) { return { create: function () { created.push(name + ':' + n); } }; } };
        }
      };
    }
  };
  context.goTriggerDongBo();
  assert.deepEqual(deleted, ['dongBoHaiChieu']);
  context.caiTriggerDongBo();
  assert.deepEqual(created, ['dongBoHaiChieu:30']);
  assert.equal(deleted.includes('viecKhac'), false);
});

test('snapshot và bản sao không được trùng file nền hay file giá', function () {
  var store = {};
  var updates = [];
  var copies = [];
  context.PropertiesService = {
    getScriptProperties: function () {
      return {
        getProperty: function (k) { return store[k] || ''; },
        setProperty: function (k, v) { store[k] = String(v); }
      };
    }
  };
  context.Drive = {
    Files: {
      update: function (meta, id) {
        updates.push(id);
        return { id: id, name: meta.name };
      },
      copy: function (meta, id) {
        copies.push({ id: id, name: meta.name });
        return { id: 'snap-moi', name: meta.name };
      }
    }
  };
  var id = context.capNhatSnapshotThat_({}, context.BASELINE_BACKUP_ID);
  assert.equal(id, 'snap-moi');
  assert.equal(store.SNAPSHOT_FILE_ID, 'snap-moi');
  assert.equal(updates.length, 0);
  assert.equal(copies[0].id, context.EXCEL_ID);
  assert.equal(context.capNhatSnapshotThat_({}, 'snap-moi'), 'snap-moi');
  assert.deepEqual(updates, ['snap-moi']);
  assert.throws(function () {
    context.saoChepFile_(context.BASELINE_BACKUP_ID, 'PHIEU BAO GIA VAN PHAT - SNAPSHOT.xlsx');
  }, /không ghi đè bản sao lưu nền/);
  context.Drive.Files.copy = function () { return { id: context.BASELINE_BACKUP_ID, name: 'x' }; };
  assert.throws(function () {
    context.saoChepFile_(context.EXCEL_ID, 'PHIEU BAO GIA VAN PHAT - 2026_BACKUP_x.xlsx');
  }, /bản sao không an toàn/);
  assert.equal(context.idCamGhi_(context.BASELINE_BACKUP_ID), true);
  assert.equal(context.idCamGhi_(context.EXCEL_ID), false);
});

function lucNgay(y, thang, ngay, gio, phut) {
  return new Date(Date.UTC(y, thang - 1, ngay, (gio || 0) - 7, phut || 0, 0));
}

function stylesToiThieu() {
  return '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cellXfs count="1"><xf numFmtId="0"/></cellXfs></styleSheet>';
}

test('ngày cùng một ngày không thành diff, ngày khác ghi serial', function () {
  var d09 = lucNgay(2026, 10, 9, 14, 0);
  var d12 = lucNgay(2026, 12, 9, 15, 0);
  var d16 = lucNgay(2026, 9, 16, 14, 0);
  var d10 = lucNgay(2026, 10, 10, 14, 0);
  assert.equal(context.cungGiaTri_(46304, d09), true);
  assert.equal(context.cungGiaTri_('46304', d09), true);
  assert.equal(context.cungGiaTri_(46304, '09/10/2026'), true);
  assert.equal(context.cungGiaTri_(d09, '09/10/2026'), true);
  assert.equal(context.cungGiaTri_(d09, '9/10/2026'), true);
  assert.equal(context.cungGiaTri_(d09, '2026-10-09'), true);
  assert.equal(context.cungGiaTri_(46365, d12), true);
  assert.equal(context.cungGiaTri_(46281, d16), true);
  assert.equal(context.cungGiaTri_(46304.583333, d09), true);
  assert.equal(context.cungGiaTri_('2026-10-09T07:00:00.000Z', 46304), true);
  assert.equal(context.cungGiaTri_(46304, d10), false);
  assert.equal(context.cungGiaTri_('010', '10'), false);
  assert.equal(context.cungGiaTri_(12000, 12000.5), false);
  var ghiD10 = context.giaTriGhiExcel_(d10);
  assert.equal(typeof ghiD10, 'number');
  assert.equal(Math.floor(ghiD10 + 1e-9), 46305);
  assert.ok(ghiD10 < 46306);
  assert.equal(context.giaTriGhiExcel_(12000), 12000);
  assert.equal(context.giaTriGhiExcel_('Hop'), 'Hop');

  var HD = 'Hóa Đơn Đầu Vào';
  var goc = moDayDu();
  var nen = clone(goc);
  var excel = clone(goc);
  var sheet = clone(goc);
  datCot(nen, HD, 'HDV1|VP001', 'Ngày Lập HĐ', 46304);
  datCot(excel, HD, 'HDV1|VP001', 'Ngày Lập HĐ', '46304');
  datCot(sheet, HD, 'HDV1|VP001', 'Ngày Lập HĐ', d09);
  var plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true, plan.lyDo);
  assert.equal(plan.log.some(function (d) { return d.cot === 'Ngày Lập HĐ'; }), false);
  assert.equal(plan.canXuat, false);

  sheet = clone(goc);
  datCot(nen, HD, 'HDV1|VP001', 'Ngày Lập HĐ', 46304);
  datCot(excel, HD, 'HDV1|VP001', 'Ngày Lập HĐ', 46304);
  datCot(sheet, HD, 'HDV1|VP001', 'Ngày Lập HĐ', '09/10/2026');
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.log.some(function (d) { return d.cot === 'Ngày Lập HĐ'; }), false);

  sheet = clone(goc);
  datCot(sheet, HD, 'HDV1|VP001', 'Ngày Lập HĐ', d10);
  plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true, plan.lyDo);
  var lech = plan.log.filter(function (d) { return d.tab === HD && d.cot === 'Ngày Lập HĐ' && d.nguon === 'sheet'; });
  assert.equal(lech.length, 1);
  assert.equal(lech[0].cu, '46304');
  assert.equal(Math.floor(Number(lech[0].moi) + 1e-9), 46305);
  assert.ok(Number(lech[0].moi) < 46306);
  assert.equal(lech[0].moi.indexOf('GMT'), -1);
  assert.equal(lech[0].moi.indexOf('Fri'), -1);

  var files = {
    'xl/styles.xml': stylesToiThieu(),
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><c r="D2" t="inlineStr"><is><t>' +
      d10.toString().replace(/\(.*\)/, '').trim() + '</t></is></c></sheetData></worksheet>'
  };
  if (!/GMT[+-]\d{4}/.test(files['xl/worksheets/sheet1.xml'])) {
    files['xl/worksheets/sheet1.xml'] = '<worksheet><sheetData><c r="D2" t="inlineStr"><is><t>Sat Oct 10 2026 14:00:00 GMT+0700</t></is></c></sheetData></worksheet>';
  }
  assert.equal(context.chuanHoaNgayXlsx_(files) >= 1, true);
  var soXuat = Number((files['xl/worksheets/sheet1.xml'].match(/<v>([^<]+)<\/v>/) || [])[1]);
  assert.equal(Math.floor(soXuat + 1e-9), 46305);
  assert.ok(soXuat < 46306);
  assert.equal(/t="inlineStr"/.test(files['xl/worksheets/sheet1.xml']), false);
  assert.equal(/GMT/.test(files['xl/worksheets/sheet1.xml']), false);
  assert.match(files['xl/styles.xml'], /formatCode="dd\/mm\/yyyy"/);
  assert.match(files['xl/worksheets/sheet1.xml'], /s="1"/);
  var lan2 = context.chuanHoaNgayXlsx_(files);
  assert.equal(lan2, 0);
  var soXf = (files['xl/styles.xml'].match(/<xf\b/g) || []).length;
  context.baoDamDinhDangNgay_(files);
  assert.equal((files['xl/styles.xml'].match(/<xf\b/g) || []).length, soXf);

  var o = context.theOMoi_('D2', d10, '');
  var soO = Number((o.match(/<v>([^<]+)<\/v>/) || [])[1]);
  assert.equal(Math.floor(soO + 1e-9), 46305);
  assert.ok(soO < 46306);
  assert.equal(/inlineStr|GMT|Oct/.test(o), false);
});

function dateTuSerialGioTuong(n) {
  var ngaySo = Math.floor(n + 1e-9);
  var giay = Math.round((n - ngaySo) * 86400);
  return new Date(Date.UTC(1899, 11, 30) + ngaySo * 86400000 + giay * 1000);
}

test('Ngày Lập Phiếu giữ giờ tường, không làm tròn 46255.88 thành 46256', function () {
  var mau = [46255.88472222222, 46257.7659, 46268.82375];
  var tron = [46256, 46258, 46269];
  mau.forEach(function (serial, i) {
    var gioTuong = dateTuSerialGioTuong(serial);
    var gioThat = new Date(gioTuong.getTime() - 7 * 60 * 60 * 1000);
    assert.equal(context.cungGiaTri_(serial, gioThat), true, String(serial));
    assert.equal(context.cungGiaTri_(serial, gioTuong), false, String(serial));
    assert.equal(context.cungGiaTri_(String(serial), gioThat), true, String(serial));
    assert.equal(context.cungGiaTri_(serial, tron[i]), false, String(serial));
    var ghi = context.giaTriGhiExcel_(gioThat);
    assert.equal(typeof ghi, 'number');
    assert.ok(Math.abs(ghi - serial) < 1 / 86400, String(ghi));
    assert.notEqual(ghi, tron[i]);
    assert.equal(Math.round(ghi) === tron[i] && Math.abs(ghi - serial) > 0.1, false);
    var xml = context.theOMoi_('C2', gioThat, '');
    var so = Number((xml.match(/<v>([^<]+)<\/v>/) || [])[1]);
    assert.ok(Math.abs(so - serial) < 1 / 86400, xml);
    assert.notEqual(so, tron[i]);
    assert.equal(/GMT|inlineStr/.test(xml), false);
    assert.equal(context.giaTriGhiExcel_(serial), serial);
  });

  var XK = 'Lịch Sử Xuất Kho';
  var goc = moDayDu();
  var nen = clone(goc);
  var excel = clone(goc);
  var sheet = clone(goc);
  var khoa = 'PX-20260821-211451';
  var cfg = context.timCauHinh_(XK);
  var tab = nen.sheets[XK];
  var idxPhieu = tab.col[context.chuanTieuDe_('Số Phiếu / Mã Đơn')];
  var idxNgay = tab.col[context.chuanTieuDe_('Ngày Lập Phiếu')];
  function ganPhieu(model, ngay) {
    var hang = model.sheets[XK].rows;
    hang[khoa] = { row: 5, cells: {} };
    hang[khoa].cells[idxPhieu] = { v: khoa, f: false, img: false, formula: '', ref: 'B5' };
    hang[khoa].cells[idxNgay] = { v: ngay, f: false, img: false, formula: '', ref: 'C5' };
  }
  ganPhieu(nen, 46255.88472222222);
  ganPhieu(excel, 46255.88472222222);
  ganPhieu(sheet, new Date(dateTuSerialGioTuong(46255.88472222222).getTime() - 7 * 60 * 60 * 1000));
  var plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true, plan.lyDo);
  assert.equal(plan.log.some(function (d) { return d.khoa === khoa; }), false);
  assert.equal(plan.ghiSheet.some(function (d) { return d.giaTri === 46256 || d.giaTri === 46255; }), false);

  ganPhieu(sheet, 46256);
  plan = context.gopBaBen_(nen, excel, sheet, {});
  var dong = plan.log.filter(function (d) { return d.khoa === khoa && d.cot === 'Ngày Lập Phiếu'; });
  assert.equal(dong.length, 1);
  assert.notEqual(Number(dong[0].moi), 46255.88472222222);
  assert.equal(plan.ghiSheet.some(function (d) { return d.khoa === khoa && d.giaTri === 46256; }), false);
  assert.equal(context.giaTriGhiExcel_(46255.88472222222), 46255.88472222222);
  assert.equal(cfg.khoa[0], 'Số Phiếu / Mã Đơn');
});

function gridHoaDon(dong) {
  var cfg = context.timCauHinh_('Hóa Đơn Đầu Vào');
  return gridFrom([cfg.tieuDe].concat(dong));
}

function ganHoaDon(model, grid) {
  var cfg = context.timCauHinh_('Hóa Đơn Đầu Vào');
  var header = context.timHangTieuDe_(grid, cfg.khoa);
  model.sheets['Hóa Đơn Đầu Vào'].rows = context.hangTheoKhoa_(grid, header, cfg);
  model.sheets['Hóa Đơn Đầu Vào'].col = header.col;
  model.sheets['Hóa Đơn Đầu Vào'].headers = header.headers;
  return model;
}

test('Ngày Lập Phiếu: Date theo múi bảng tính, chữ giờ tường, không cộng 7 hay 14 giờ', function () {
  function serial(nam, thang, ngay, gio, phut, giay) {
    return context.serialTuThanhPhan_(nam, thang, ngay, gio, phut, giay || 0);
  }
  var s2114 = serial(2026, 8, 21, 21, 14, 0);
  var s211451 = serial(2026, 8, 21, 21, 14, 51);
  var s212413 = serial(2026, 8, 21, 21, 24, 13);
  var s213549 = serial(2026, 8, 21, 21, 35, 49);
  var s214743 = serial(2026, 8, 21, 21, 47, 43);
  var s230835 = serial(2026, 8, 21, 23, 8, 35);
  var s054534 = serial(2026, 8, 22, 5, 45, 34);
  var s060455 = serial(2026, 8, 22, 6, 4, 55);
  var s131558 = serial(2026, 8, 23, 13, 15, 58);
  var s132831 = serial(2026, 8, 23, 13, 28, 31);
  assert.ok(Math.abs(s2114 - 46255.88472222222) < 1e-9);
  assert.ok(Math.abs(s131558 - 46257.55275462963) < 1e-9);
  assert.ok(Math.abs(s132831 - 46257.56146990741) < 1e-9);

  var instant2114 = new Date(Date.UTC(2026, 7, 21, 14, 14, 0));
  var seen = [];
  context.Utilities = {
    formatDate: function (date, tz) {
      seen.push(tz);
      return context.formatIntlNgayGio_(date, tz);
    }
  };
  context.datMuiGioSheet_('Asia/Ho_Chi_Minh');
  [s2114, s211451, s212413, s213549, s214743, s230835, s054534, s060455, s131558, s132831].forEach(function (n) {
    var ngaySo = Math.floor(n + 1e-9);
    var giay = Math.round((n - ngaySo) * 86400);
    var gio = Math.floor(giay / 3600);
    var phut = Math.floor((giay % 3600) / 60);
    var sec = giay % 60;
    var instant = new Date(Date.UTC(1899, 11, 30) + ngaySo * 86400000 + giay * 1000 - 7 * 3600000);
    assert.equal(context.cungGiaTri_(n, instant), true, String(n));
    assert.equal(context.cungGiaTri_(n, n + 7 / 24), false, String(n));
    assert.equal(context.cungGiaTri_(n, n + 14 / 24), false, String(n));
    var ghi = context.giaTriGhiExcel_(instant);
    assert.ok(Math.abs(ghi - n) < 1 / 86400, String(ghi) + ' vs ' + n);
    assert.ok(Math.abs(ghi - (n + 7 / 24)) > 1 / 24);
    assert.equal(gio + phut + sec >= 0, true);
  });
  assert.ok(seen.indexOf('Asia/Ho_Chi_Minh') >= 0);
  assert.equal(seen.indexOf('UTC'), -1);
  assert.equal(seen.indexOf('America/Los_Angeles'), -1);

  context.datMuiGioSheet_('UTC');
  assert.equal(context.cungGiaTri_(s2114, instant2114), false);
  context.datMuiGioSheet_('America/Los_Angeles');
  assert.equal(context.cungGiaTri_(s2114, instant2114), false);
  context.datMuiGioSheet_('Asia/Ho_Chi_Minh');
  assert.equal(context.cungGiaTri_(s2114, instant2114), true);
  assert.equal(context.cungGiaTri_(s230835, '2026-08-21 23:08:35'), true);
  assert.equal(context.cungGiaTri_(s2114, '8/21/26 21:14'), true);
  assert.equal(context.cungGiaTri_(s054534, '2026-08-22 05:45:34'), true);
  assert.equal(context.cungGiaTri_(s131558, '2026-08-23 13:15:58'), true);
  assert.equal(context.cungGiaTri_(46255.88472, 46256.46806), false);
  assert.equal(context.cungGiaTri_(46257.55275, 46257.84442), false);

  delete context.Utilities;
  context.datMuiGioSheet_('Asia/Ho_Chi_Minh');
});

test('xuống dòng \\r\\n và \\n không thành diff', function () {
  assert.equal(context.cungGiaTri_('Dong 1\r\nDong 2', 'Dong 1\nDong 2'), true);
  assert.equal(context.cungGiaTri_('Ten\r\nSP', 'Ten\nSP'), true);
  assert.equal(context.cungGiaTri_('Ten\r\nSP', 'Ten SP'), false);
  var goc = moDayDu();
  var nen = clone(goc);
  var excel = clone(goc);
  var sheet = clone(goc);
  datCot(nen, DM, 'VP001', TEN, 'But\r\nbi');
  datCot(excel, DM, 'VP001', TEN, 'But\r\nbi');
  datCot(sheet, DM, 'VP001', TEN, 'But\nbi');
  var plan = context.gopBaBen_(nen, excel, sheet, {});
  assert.equal(plan.ok, true, plan.lyDo);
  assert.equal(plan.log.some(function (d) { return d.khoa === 'VP001' && d.cot === TEN; }), false);
  assert.equal(plan.canXuat, false);
});

test('hóa đơn kế thừa số HĐ, bỏ khóa rác, dừng tại TỔNG CỘNG', function () {
  var cfg = context.timCauHinh_('Hóa Đơn Đầu Vào');
  var dong = function (map) { return dongTheoTieuDe(cfg.tieuDe, map); };
  var tong = cfg.tieuDe.map(function () { return ''; });
  tong[0] = 'TỔNG CỘNG';
  var grid = gridHoaDon([
    dong({ 'Số Hóa Đơn': 'HD1', 'Mã SP': 'VP001', 'Số Lượng': 2, 'Ngày Lập HĐ': 46304 }),
    dong({ 'Số Hóa Đơn': '', 'Mã SP': 'VP482', 'Số Lượng': 1, 'Tên Hàng Hóa / Quy Cách': 'Keo' }),
    dong({ 'Số Hóa Đơn': '', 'Mã SP': 'VP482', 'Số Lượng': 4, 'Tên Hàng Hóa / Quy Cách': 'Keo le' }),
    dong({ 'Số Hóa Đơn': '|VP483', 'Mã SP': '|VP483' }),
    dong({ 'Số Hóa Đơn': '', 'Mã SP': '|⚠ Không khớp' }),
    tong,
    dong({ 'Số Hóa Đơn': '', 'Mã SP': 'VP999', 'Số Lượng': 9 })
  ]);
  var header = context.timHangTieuDe_(grid, cfg.khoa);
  var rows = context.hangTheoKhoa_(grid, header, cfg);
  assert.ok(rows['HD1|VP001']);
  assert.ok(rows['HD1|VP482']);
  assert.ok(rows['HD1|VP482#2']);
  var oSo = rows['HD1|VP482'].cells[header.col[context.chuanTieuDe_('Số Hóa Đơn')]];
  assert.equal(!oSo || oSo.v == null || oSo.v === '', true);
  assert.equal(rows['HD1|VP999'], undefined);
  assert.equal(Object.keys(rows).some(function (k) { return k.charAt(0) === '|' || k.indexOf('⚠') >= 0 || k.indexOf('VP999') >= 0; }), false);
  assert.equal(context.khoaHong_('|VP482'), true);
  assert.equal(context.khoaHong_('|VP482|||'), true);
  assert.equal(context.khoaHong_('||'), true);
  assert.equal(context.khoaHong_('|⚠ Không khớp'), true);
  assert.equal(context.khoaHong_('|VP483'), true);
  assert.equal(context.khoaHong_('HD1|VP482'), false);
  assert.equal(context.phanKhoa_('HD9|VP482#2', 0), 'HD9');
  assert.equal(context.phanKhoa_('HD9|VP482#2', 1), 'VP482');
  assert.equal(context.phanKhoa_('|VP482', 0), '');

  var goc = ganHoaDon(moDayDu(), gridHoaDon([
    dong({ 'Số Hóa Đơn': 'HD1', 'Mã SP': 'VP001', 'Số Lượng': 2 }),
    dong({ 'Mã SP': 'VP482', 'Số Lượng': 1 })
  ]));
  var sheet = ganHoaDon(clone(goc), gridHoaDon([
    dong({ 'Số Hóa Đơn': 'HD1', 'Mã SP': 'VP001', 'Số Lượng': 2 }),
    dong({ 'Mã SP': 'VP482', 'Số Lượng': 1 })
  ]));
  var plan = context.gopBaBen_(clone(goc), clone(goc), sheet, {});
  assert.equal(plan.ok, true, plan.lyDo);
  assert.equal(plan.themDong.length, 0);
  assert.equal(plan.canXuat, false);

  var rac = clone(goc);
  rac.sheets['Hóa Đơn Đầu Vào'].rows['|VP482|||'] = { row: 40, cells: { 6: { v: '|VP482|||', f: false, img: false, formula: '' } } };
  rac.sheets['Hóa Đơn Đầu Vào'].rows['|VP483'] = { row: 41, cells: { 6: { v: '|VP483', f: false, img: false, formula: '' } } };
  rac.sheets['Hóa Đơn Đầu Vào'].rows['|⚠ Không khớp'] = { row: 42, cells: { 6: { v: '⚠', f: false, img: false, formula: '' } } };
  rac.sheets['Hóa Đơn Đầu Vào'].rows['||'] = { row: 43, cells: {} };
  plan = context.gopBaBen_(clone(goc), clone(goc), rac, {});
  assert.equal(plan.ok, true, plan.lyDo);
  assert.equal(plan.canXuat, false);
  assert.equal(plan.themDong.some(function (d) { return context.khoaHong_(d.khoa); }), false);
  assert.equal(plan.xoaDong.some(function (d) { return context.khoaHong_(d.khoa); }), false);
  assert.equal(plan.log.some(function (d) { return context.khoaHong_(d.khoa); }), false);

  var nenRac = clone(goc);
  nenRac.sheets['Hóa Đơn Đầu Vào'].rows['|VP590'] = { row: 44, cells: {} };
  var sheetRac = clone(nenRac);
  plan = context.gopBaBen_(nenRac, clone(goc), sheetRac, {});
  assert.equal(plan.ok, true, plan.lyDo);
  assert.equal(plan.xoaDong.some(function (d) { return d.khoa === '|VP590'; }), false);
  assert.equal(/xóa quá nhiều dòng/.test(plan.lyDo || ''), false);
});

test('thêm dòng hóa đơn ghi từng cột khóa và chèn trên TỔNG CỘNG', function () {
  var cfg = context.timCauHinh_('Hóa Đơn Đầu Vào');
  var tieuDe = cfg.tieuDe.slice();
  var n = tieuDe.length;
  function hang(vals) {
    var r = [];
    var i;
    for (i = 0; i < n; i++) r.push(vals[i] == null ? '' : vals[i]);
    return r;
  }
  var dong1 = hang([]);
  dong1[1] = 'HD1';
  dong1[6] = 'VP001';
  dong1[9] = 2;
  var tong = hang([]);
  tong[0] = 'TỔNG CỘNG';
  var data = [tieuDe, dong1, tong];
  var fRong = tieuDe.map(function () { return ''; });
  var fDuLieu = fRong.slice();
  fDuLieu[6] = '=IF(C2="","","VP001")';
  var forms = [fRong.slice(), fDuLieu, fRong.slice()];
  var sh = taoSheetNho('Hóa Đơn Đầu Vào', data, forms);
  var ss = { getSheetByName: function () { return sh; } };
  context.apDungKeHoach_(ss, {
    ghiSheet: [],
    xoaDong: [],
    themDong: [{
      tab: 'Hóa Đơn Đầu Vào',
      khoa: 'HD9|VP482#2',
      cells: { 4: 'NCC moi', 9: 3 }
    }]
  });
  assert.deepEqual(sh._inserted, [3]);
  assert.equal(sh._data[2][1], 'HD9');
  assert.equal(sh._data[2][4], 'NCC moi');
  assert.equal(sh._data[2][9], 3);
  assert.match(sh._forms[2][6], /C3/);
  assert.equal(sh._data[2][6] === 'HD9|VP482' || sh._data[2][6] === 'VP482', false);
  assert.equal(JSON.stringify(sh._data).indexOf('HD9|VP482'), -1);
  assert.equal(JSON.stringify(sh._data).indexOf('|VP482'), -1);
  assert.equal(sh._data[3][0], 'TỔNG CỘNG');
  assert.equal(sh._data[1][1], 'HD1');
});

test('mã nguồn không chứa bí mật, không tạo file giá mới, không gọi KiotViet', function () {
  var src = ['Config.gs', 'Xlsx.gs', 'Logic.gs', 'DongBo.gs', 'appsscript.json'].map(function (f) {
    return fs.readFileSync(path.join(root, f), 'utf8');
  }).join('\n');
  assert.equal(src.includes('client_secret'), false);
  assert.equal(src.includes('MailApp'), false);
  assert.equal(src.includes('GmailApp'), false);
  assert.equal(src.includes('api.kiotviet'), false);
  assert.equal(src.includes('SYNC_CanhBao'), true);
  assert.equal(src.includes('Drive.Files.create'), false);
  assert.equal(src.includes('funnylams'), false);
  assert.equal(src.includes('1jkmfMIJsoZrDlOxmkqbj44GOsNb1eh3UNk3Tyn0MaJs'), false);
  assert.equal(src.includes('AIza'), false);
  assert.equal(src.includes(context.BASELINE_BACKUP_ID), true);
  assert.equal(context.SHEET_NAMES.length, 13);
  assert.equal(context.timCauHinh_(DM).cotChiExcel.length, 4);
  assert.equal(context.timCauHinh_(DM).viTriExcel['Thương Hiệu'], 18);
  assert.equal(context.timCauHinh_(DM).viTriExcel['Quy Cách'], 19);
  assert.equal(context.HANDLER_DONG_BO, 'dongBoHaiChieu');
  var dongBoSrc = fs.readFileSync(path.join(root, 'DongBo.gs'), 'utf8');
  assert.equal(dongBoSrc.indexOf('2026_BACKUP_'), -1);
  assert.equal(dongBoSrc.indexOf('deps.saoLuu'), -1);
  assert.equal(dongBoSrc.indexOf('Drive.Files.create'), -1);
});
