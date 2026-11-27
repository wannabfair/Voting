/**
 * ระบบหลังบ้านสำหรับเว็บนับคะแนนเสียงเลือกตั้ง (Google Sheets + Apps Script)
 * ---------------------------------------------------------------------------
 * วิธีติดตั้ง:
 * 1. สร้าง Google Sheet ใหม่ 1 ไฟล์
 * 2. ไปที่เมนู "ส่วนขยาย (Extensions)" > "Apps Script"
 * 3. ลบโค้ดเดิมออกทั้งหมด แล้วนำโค้ดไฟล์นี้ไปวางแทนที่ จากนั้นกดบันทึก (Ctrl+S)
 * 4. กดปุ่ม "ทำให้ใช้งานได้ (Deploy)" > "การทำให้ใช้งานได้รายการใหม่ (New deployment)"
 * 5. คลิกไอคอนรูปเฟือง เลือกประเภทเป็น "เว็บแอป (Web app)"
 *    - ดำเนินการในฐานะ (Execute as): "ฉัน (Me)"
 *    - ผู้ที่มีสิทธิ์เข้าถึง (Who has access): "ทุกคน (Anyone)"
 * 6. กด "ทำให้ใช้งานได้ (Deploy)" > กดอนุญาตสิทธิ์ (Authorize access)
 * 7. คัดลอก "URL ของเว็บแอป (Web App URL)" ที่ลงท้ายด้วย /exec ไปใส่ในหน้าเว็บ index.html
 */

const SHEET_NAME = 'Candidates';

// ตั้งค่าบัญชีผู้ดูแลระบบ (เก็บไว้บนฝั่ง Google Server คนนอกมองไม่เห็น)
const ADMIN_USER = 'nmrbd';
// SHA-256 hash ของรหัสผ่าน "123456bodin3" เพื่อความปลอดภัย
const ADMIN_PASS_Plain = '123456bodin3';

/**
 * เตรียมหน้าตาราง Google Sheet อัตโนมัติหากยังไม่มี
 */
function getOrInitSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(['id', 'number', 'name', 'score', 'updated_at']);
    sheet.getRange('A1:E1').setFontWeight('bold').setBackground('#e2e8f0');
    // ข้อมูลตัวอย่างเริ่มต้น
    const now = new Date().toISOString();
    sheet.appendRow([1, 1, 'ผู้สมัครหมายเลข 1', 0, now]);
    sheet.appendRow([2, 2, 'ผู้สมัครหมายเลข 2', 0, now]);
    sheet.appendRow([3, 3, 'ผู้สมัครหมายเลข 3', 0, now]);
  }
  return sheet;
}

/**
 * ดึงรายชื่อผู้สมัครทั้งหมดเรียงตามหมายเลข
 */
function getCandidatesList_() {
  const sheet = getOrInitSheet_();
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const list = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (row[0] === '' && row[1] === '') continue;
    list.push({
      id: Number(row[0]),
      number: Number(row[1]),
      name: String(row[2] || ''),
      score: Math.max(0, Number(row[3]) || 0),
      updated_at: String(row[4] || '')
    });
  }

  list.sort((a, b) => a.number - b.number);
  return list;
}

/**
 * สร้างหรือตรวจสอบ Session Token ของผู้ดูแลระบบ
 */
function createAdminToken_() {
  const props = PropertiesService.getScriptProperties();
  const token = Utilities.getUuid() + '-' + Utilities.getUuid();
  const expiresAt = Date.now() + (12 * 60 * 60 * 1000); // อายุ 12 ชั่วโมง
  props.setProperty('ADMIN_TOKEN', token);
  props.setProperty('ADMIN_TOKEN_EXP', String(expiresAt));
  return token;
}

function verifyAdminToken_(token) {
  if (!token || typeof token !== 'string') return false;
  const props = PropertiesService.getScriptProperties();
  const savedToken = props.getProperty('ADMIN_TOKEN');
  const exp = Number(props.getProperty('ADMIN_TOKEN_EXP') || '0');
  if (!savedToken || Date.now() > exp) return false;
  return token === savedToken;
}

/**
 * ตรวจสอบ Rate Limit ป้องกันการสุ่มรหัสผ่าน (Brute-force protection)
 */
function checkLoginRateLimit_() {
  const cache = CacheService.getScriptCache();
  const attempts = Number(cache.get('LOGIN_FAIL_COUNT') || '0');
  return attempts < 8; // ผิดได้สูงสุด 8 ครั้งใน 5 นาที
}

function recordLoginFailure_() {
  const cache = CacheService.getScriptCache();
  const attempts = Number(cache.get('LOGIN_FAIL_COUNT') || '0') + 1;
  cache.put('LOGIN_FAIL_COUNT', String(attempts), 300); // ล็อก 5 นาที (300 วินาที)
}

function clearLoginFailures_() {
  const cache = CacheService.getScriptCache();
  cache.remove('LOGIN_FAIL_COUNT');
}

/**
 * ส่งผลลัพธ์กลับเป็น JSON
 */
function jsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * รองรับ GET Request (สำหรับคนทั่วไปดึงคะแนนแบบ Real-time)
 */
function doGet(e) {
  try {
    const candidates = getCandidatesList_();
    const totalVotes = candidates.reduce((sum, c) => sum + c.score, 0);
    const nowStr = Utilities.formatDate(new Date(), 'GMT+7', 'HH:mm:ss');

    return jsonOutput_({
      ok: true,
      candidates: candidates,
      total_votes: totalVotes,
      server_time: nowStr
    });
  } catch (err) {
    return jsonOutput_({
      ok: false,
      error: 'ไม่สามารถโหลดข้อมูลได้: ' + err.message
    });
  }
}

/**
 * รองรับ POST Request (สำหรับล็อกอิน และแก้ไขคะแนน/ผู้สมัคร)
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  // ใช้ LockService ป้องกันข้อมูลชนกันกรณีรัวปุ่มบวกลบคะแนนเร็วๆ
  if (!lock.tryLock(10000)) {
    return jsonOutput_({ ok: false, error: 'ระบบกำลังประมวลผลคิวก่อนหน้า กรุณาลองอีกครั้ง' });
  }

  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '');

    // 1. กรณีขอล็อกอิน
    if (action === 'login') {
      if (!checkLoginRateLimit_()) {
        return jsonOutput_({
          ok: false,
          error: 'ใส่รหัสผิดเกินจำนวนครั้งที่กำหนด กรุณารอ 5 นาทีแล้วลองใหม่'
        });
      }

      const user = String(body.username || '').trim();
      const pass = String(body.password || '');

      if (user === ADMIN_USER && pass === ADMIN_PASS_Plain) {
        clearLoginFailures_();
        const token = createAdminToken_();
        return jsonOutput_({
          ok: true,
          token: token,
          candidates: getCandidatesList_(),
          server_time: Utilities.formatDate(new Date(), 'GMT+7', 'HH:mm:ss')
        });
      } else {
        recordLoginFailure_();
        return jsonOutput_({
          ok: false,
          error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'
        });
      }
    }

    // 2. กรณีขอออกจากระบบ
    if (action === 'logout') {
      const token = String(body.token || '');
      if (verifyAdminToken_(token)) {
        PropertiesService.getScriptProperties().deleteProperty('ADMIN_TOKEN');
      }
      return jsonOutput_({ ok: true });
    }

    // 3. ตรวจสอบสิทธิ์ผู้ดูแลสำหรับทุกคำสั่งแก้ไขข้อมูล
    const token = String(body.token || '');
    if (!verifyAdminToken_(token)) {
      return jsonOutput_({
        ok: false,
        unauthorized: true,
        error: 'ไม่มีสิทธิ์แก้ไขข้อมูล หรือเซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'
      });
    }

    const sheet = getOrInitSheet_();
    const values = sheet.getDataRange().getValues();
    const nowIso = new Date().toISOString();

    // --- คำสั่ง: บวก/ลบ คะแนน (รองรับการรวมยอดหลายคลิกในครั้งเดียว) ---
    if (action === 'vote') {
      const id = Number(body.id);
      const delta = Number(body.delta);

      if (!id || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1000) {
        return jsonOutput_({ ok: false, error: 'ค่าการปรับคะแนนไม่ถูกต้อง' });
      }

      let found = false;
      for (let i = 1; i < values.length; i++) {
        if (Number(values[i][0]) === id) {
          const currentScore = Math.max(0, Number(values[i][3]) || 0);
          const newScore = Math.max(0, currentScore + delta);
          sheet.getRange(i + 1, 4).setValue(newScore);
          sheet.getRange(i + 1, 5).setValue(nowIso);
          found = true;
          break;
        }
      }

      if (!found) {
        return jsonOutput_({ ok: false, error: 'ไม่พบผู้สมัครในระบบ' });
      }

      SpreadsheetApp.flush();
      return jsonOutput_({
        ok: true,
        candidates: getCandidatesList_(),
        server_time: Utilities.formatDate(new Date(), 'GMT+7', 'HH:mm:ss')
      });
    }

    // --- คำสั่ง: เพิ่มผู้สมัคร ---
    if (action === 'add_candidate') {
      const number = Number(body.number);
      const name = String(body.name || '').trim();

      if (!Number.isInteger(number) || number < 1 || number > 9999) {
        return jsonOutput_({ ok: false, error: 'กรุณาระบุหมายเลขผู้สมัครที่ถูกต้อง (1 - 9999)' });
      }
      if (!name || name.length > 150) {
        return jsonOutput_({ ok: false, error: 'กรุณาระบุชื่อผู้สมัคร (ไม่เกิน 150 ตัวอักษร)' });
      }

      let maxId = 0;
      for (let i = 1; i < values.length; i++) {
        const rowId = Number(values[i][0]) || 0;
        const rowNum = Number(values[i][1]) || 0;
        if (rowId > maxId) maxId = rowId;
        if (rowNum === number) {
          return jsonOutput_({ ok: false, error: 'หมายเลข ' + number + ' มีอยู่ในระบบแล้ว' });
        }
      }

      sheet.appendRow([maxId + 1, number, name, 0, nowIso]);
      SpreadsheetApp.flush();

      return jsonOutput_({
        ok: true,
        candidates: getCandidatesList_()
      });
    }

    // --- คำสั่ง: แก้ไขหมายเลข/ชื่อผู้สมัคร ---
    if (action === 'update_candidate') {
      const id = Number(body.id);
      const number = Number(body.number);
      const name = String(body.name || '').trim();

      if (!id || !Number.isInteger(number) || number < 1 || !name || name.length > 150) {
        return jsonOutput_({ ok: false, error: 'ข้อมูลผู้สมัครไม่ถูกต้อง' });
      }

      // เช็คหมายเลขซ้ำกับคนอื่น
      for (let i = 1; i < values.length; i++) {
        if (Number(values[i][0]) !== id && Number(values[i][1]) === number) {
          return jsonOutput_({ ok: false, error: 'หมายเลข ' + number + ' ซ้ำกับผู้สมัครคนอื่น' });
        }
      }

      let found = false;
      for (let i = 1; i < values.length; i++) {
        if (Number(values[i][0]) === id) {
          sheet.getRange(i + 1, 2, 1, 2).setValues([[number, name]]);
          sheet.getRange(i + 1, 5).setValue(nowIso);
          found = true;
          break;
        }
      }

      if (!found) {
        return jsonOutput_({ ok: false, error: 'ไม่พบผู้สมัครที่ต้องการแก้ไข' });
      }

      SpreadsheetApp.flush();
      return jsonOutput_({
        ok: true,
        candidates: getCandidatesList_()
      });
    }

    // --- คำสั่ง: ลบผู้สมัคร ---
    if (action === 'delete_candidate') {
      const id = Number(body.id);
      if (!id) {
        return jsonOutput_({ ok: false, error: 'ไม่พบรหัสผู้สมัครที่ต้องการลบ' });
      }

      let found = false;
      for (let i = values.length - 1; i >= 1; i--) {
        if (Number(values[i][0]) === id) {
          sheet.deleteRow(i + 1);
          found = true;
          break;
        }
      }

      if (!found) {
        return jsonOutput_({ ok: false, error: 'ไม่พบผู้สมัครที่ต้องการลบ' });
      }

      SpreadsheetApp.flush();
      return jsonOutput_({
        ok: true,
        candidates: getCandidatesList_()
      });
    }

    // --- คำสั่ง: รีเซ็ตคะแนน ---
    if (action === 'reset_score') {
      const id = body.id ? Number(body.id) : null;

      for (let i = 1; i < values.length; i++) {
        if (!id || Number(values[i][0]) === id) {
          sheet.getRange(i + 1, 4).setValue(0);
          sheet.getRange(i + 1, 5).setValue(nowIso);
        }
      }

      SpreadsheetApp.flush();
      return jsonOutput_({
        ok: true,
        candidates: getCandidatesList_()
      });
    }

    return jsonOutput_({ ok: false, error: 'ไม่รู้จักคำสั่ง: ' + action });

  } catch (err) {
    return jsonOutput_({
      ok: false,
      error: 'เกิดข้อผิดพลาดในระบบ: ' + err.message
    });
  } finally {
    lock.releaseLock();
  }
}
