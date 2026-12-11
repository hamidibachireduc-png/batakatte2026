/**
 * تطبيق متابعة بطاقات الانخراط
 */

const SHEET_ID = "1pelaXgMcMGWK5RAK9PE-Afg3muM-uEZGH1x5FavwLLA"; // مُعرّف الجدول
const SHEET_NAME = "متابعة بيانات بطاقات الانخراط";

// دالة تشغيل واجهة الويب
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('نظام متابعة بطاقات الانخراط')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
.addMetaTag('viewport', 'width=1200');}

// جلب جميع البيانات من الجدول
function getSheetData() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
  const lastRow = sheet.getLastRow();
  
  if (lastRow < 2) return { records: [], stats: {} };
  
  // قراءة الأعمدة من A إلى M (13 عموداً)
  const range = sheet.getRange(2, 1, lastRow - 1, 13);
  const values = range.getDisplayValues();
  
  let totalAdvance = 0;
  let totalCards = 0;
  let paidCount = 0;
  let unpaidCount = 0;
  
  const records = values.map((row, index) => {
    const advance = parseFloat((row[3] || "0").replace(/[^0-9.-]+/g, "")) || 0;
    const cards = parseFloat((row[8] || "0").replace(/[^0-9.-]+/g, "")) || 0;
    const status = (row[9] || "").trim();
    
    totalAdvance += advance;
    totalCards += cards;
    if (status === "مسدد") paidCount++;
    else if (status === "غير مسدد" || status === "") unpaidCount++;
    
    return {
      rowIndex: index + 2,
      coordinator: row[0],       // المنسق
      wilaya: row[1],            // الولاية
      fullName: row[2],          // الاسم الكامل
      advanceAmount: row[3],     // قيمة مبلغ التسبيق دج
      receiptDate: row[4],       // تاريخ انجاز الايصال
      receiptNumber: row[5],     // رقم ايصال التسبيق
      receiptLink: row[6],       // رابط ايصال التسديد
      phone: row[7],             // رقم الهاتف
      cardsAmount: row[8],       // مبلغ البطاقات
      paymentStatus: row[9],     // حالة الدفع
      paymentDate: row[10],      // تاريخ التسديد
      paymentReceiptNo: row[11], // رقم وصل الدفع
      paymentReceiptLink: row[12]// رابط وصل التسديد
    };
  });
  
  return {
    records: records,
    stats: {
      totalAdvance: totalAdvance,
      totalCards: totalCards,
      paidCount: paidCount,
      unpaidCount: unpaidCount,
      totalCount: records.length
    }
  };
}

// حفظ أو تحديث بيانات الولاية
function saveRecord(formData) {
  try {
    const ss = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
    const rowIndex = parseInt(formData.rowIndex);
    
    if (!rowIndex || rowIndex < 2) {
      throw new Error("رقم الصف غير صحيح.");
    }
    
    // تحديث الأعمدة في الصف المحدد
    sheet.getRange(rowIndex, 1).setValue(formData.coordinator);
    sheet.getRange(rowIndex, 2).setValue(formData.wilaya);
    sheet.getRange(rowIndex, 3).setValue(formData.fullName);
    sheet.getRange(rowIndex, 4).setValue(formData.advanceAmount);
    sheet.getRange(rowIndex, 5).setValue(formData.receiptDate);
    sheet.getRange(rowIndex, 6).setValue(formData.receiptNumber);
    sheet.getRange(rowIndex, 7).setValue(formData.receiptLink);
    sheet.getRange(rowIndex, 8).setValue(formData.phone);
    sheet.getRange(rowIndex, 9).setValue(formData.cardsAmount);
    sheet.getRange(rowIndex, 10).setValue(formData.paymentStatus);
    sheet.getRange(rowIndex, 11).setValue(formData.paymentDate);
    sheet.getRange(rowIndex, 12).setValue(formData.paymentReceiptNo);
    sheet.getRange(rowIndex, 13).setValue(formData.paymentReceiptLink);
    
    return { success: true, message: "تم تحديث بيانات ولاية " + formData.wilaya + " بنجاح." };
  } catch (error) {
    return { success: false, message: error.toString() };
  }
}