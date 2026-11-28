// Renders the Arabic page of reference figures for the shop's accountant from the golden
// files, so the page can never show a figure that the tests do not check.

export interface GoldenFigures {
  readonly titleAr: string;
  readonly lines: readonly { readonly unitPriceHalalas: number; readonly quantity: number }[];
  readonly expected: {
    readonly netHalalas: number;
    readonly vatHalalas: number;
    readonly totalWithVatHalalas: number;
    readonly roundingHalalas: number;
    readonly payableHalalas: number;
  };
}

/** Prints whole halalas as riyals with two decimals (MON-11): digits only, no float. */
export function formatRiyals(halalas: number): string {
  const absolute = halalas < 0 ? -halalas : halalas;
  const fraction = String(absolute % 100).padStart(2, '0');
  const riyals = String((absolute - (absolute % 100)) / 100);
  return `${halalas < 0 ? '−' : ''}${riyals}.${fraction}`;
}

function contentsOf(figures: GoldenFigures): string {
  return figures.lines
    .map((line) => `${String(line.quantity)} بسعر ${formatRiyals(line.unitPriceHalalas)}`)
    .join('، ');
}

function row(figures: GoldenFigures, showContents: boolean): string {
  const expected = figures.expected;
  const texts = [figures.titleAr, ...(showContents ? [contentsOf(figures)] : [])];
  // Amounts are marked left-to-right so that a minus sign stays in front of its digits.
  const amounts = [
    expected.netHalalas,
    expected.vatHalalas,
    expected.totalWithVatHalalas,
    expected.roundingHalalas,
    expected.payableHalalas,
  ];
  const cells = [
    ...texts.map((text) => `<td>${text}</td>`),
    ...amounts.map((amount) => `<td dir="ltr">${formatRiyals(amount)}</td>`),
  ];
  return `        <tr>${cells.join('')}</tr>`;
}

function table(rows: readonly GoldenFigures[], showContents: boolean, lastHeading: string): string {
  const headings = [
    'الحالة',
    ...(showContents ? ['المحتوى (الكمية بسعر الرف)'] : []),
    'الصافي',
    'الضريبة 15%',
    'الإجمالي شامل الضريبة',
    'مبلغ التقريب',
    lastHeading,
  ];
  return [
    '    <table>',
    `      <thead><tr>${headings.map((heading) => `<th>${heading}</th>`).join('')}</tr></thead>`,
    '      <tbody>',
    ...rows.map((figures) => row(figures, showContents)),
    '      </tbody>',
    '    </table>',
  ].join('\n');
}

const style = `
      body { font-family: 'Noto Naskh Arabic', 'Geeza Pro', Tahoma, sans-serif; margin: 2rem; color: #111; line-height: 1.7; }
      h1 { font-size: 1.4rem; margin-bottom: 0.2rem; }
      h2 { font-size: 1.1rem; margin-top: 1.6rem; }
      table { border-collapse: collapse; width: 100%; margin-top: 0.5rem; }
      th, td { border: 1px solid #555; padding: 0.35rem 0.5rem; text-align: center; }
      th { background: #eee; }
      td:first-child, td:nth-child(2) { text-align: right; }
      .note { border: 1px solid #555; padding: 0.5rem 0.8rem; margin-top: 1rem; }
      .signature { margin-top: 2.5rem; display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem 3rem; }
      .signature div { border-bottom: 1px solid #111; padding-bottom: 1.8rem; }
      @media print { body { margin: 1cm; } }`;

/** The whole page. Sales come first, then refunds of the "3 × 50.00" invoice. */
export function renderAccountantPage(
  baskets: readonly GoldenFigures[],
  refunds: readonly GoldenFigures[],
): string {
  return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <title>أرقام مرجعية لاحتساب ضريبة القيمة المضافة</title>
    <style>${style}
    </style>
  </head>
  <body>
    <h1>أرقام مرجعية لاحتساب ضريبة القيمة المضافة</h1>
    <p>نظام الكاشير — للمراجعة والاعتماد من محاسب المحل. جميع المبالغ بالريال السعودي.</p>

    <h2>طريقة الاحتساب</h2>
    <ol>
      <li>أسعار الرف شاملة ضريبة القيمة المضافة 15%، والعميل يدفع سعر الرف دائمًا.</li>
      <li>صافي السطر = مبلغ السطر بسعر الرف (السعر في الكمية) مضروبًا في 100 ومقسومًا على 115، مقرّبًا لأقرب هللة.</li>
      <li>صافي الفاتورة = مجموع صوافي الأسطر. ضريبة الفاتورة = 15% من صافي الفاتورة، مقرّبة لأقرب هللة.</li>
      <li>الإجمالي شامل الضريبة = الصافي + الضريبة.</li>
      <li>إن اختلف الإجمالي عن سعر الرف بهللة أو أكثر قليلًا، يُسجَّل الفرق في خانة «مبلغ التقريب» في الفاتورة، ويبقى المدفوع مساويًا لسعر الرف.</li>
      <li>عند الإرجاع يُردّ للعميل سعر الرف للحبات المرتجعة، ويُقسَّم صافي السطر الأصلي على الحبات بحيث يساوي مجموع صوافي المرتجعات صافي الفاتورة الأصلية تمامًا.</li>
    </ol>

    <h2>أمثلة البيع</h2>
${table(baskets, true, 'المدفوع من العميل')}

    <h2>أمثلة الإرجاع (لفاتورة «3 حبات بسعر 50.00»: الصافي 130.43)</h2>
${table(refunds, false, 'المردود للعميل')}

    <p class="note">هذه الأرقام ليست نهائية حتى يعتمدها محاسب المحل. بعد الاعتماد تصبح مرجعًا ثابتًا يختبر النظام نفسه عليه في كل تغيير، ولا تُعدَّل إلا بموافقة مالك المحل.</p>

    <div class="signature">
      <div>اسم المحاسب:</div>
      <div>التوقيع:</div>
      <div>التاريخ:</div>
      <div>ملاحظات:</div>
    </div>
  </body>
</html>
`;
}
