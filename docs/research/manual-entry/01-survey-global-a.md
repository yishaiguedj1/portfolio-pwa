# סקר שוק א׳ — Sharesight, Snowball Analytics, Portfolio Performance, Ghostfolio, Kubera, Empower, Delta, Stock Events, Simply Wall St

מחקר רשת בלבד (נאסף ב־2026-12-20). מתאר התנהגות בלבד, במילים שלנו. "לא נמצא מקור" = לא אותר מקור פומבי. חלק מדפי התמיכה (Simply Wall St, Empower) חסמו משיכה ישירה, ולכן הטענות עליהם נשענות על תקצירי חיפוש של דפי העזרה הרשמיים וסומנו בהתאם.

## Sharesight

**1. מצב ממוצע.** קיים, ונקרא "Opening balance" (סוג עסקה). נכנסים לדף האחזקה, לשונית "Trades & Income", "Add a trade or adjustment", ובוחרים "Opening balance". מזינים כמות ועלות בסיס כוללת (total cost base) או ממוצעת. ([Opening Balance](https://help.sharesight.com/us/opening-balance/))

**2. תאריך וביצועים.** המשתמש בוחר תאריך. מחיר השוק ביום זה משמש לחישוב התשואה ולא העלות שלך, כדי לא לעוות את התשואה. הסיבה: התשואה היא money-weighted, ולכן התאריך משפיע. הדוגמה בעמוד: אחזקה שנקנתה לפני שנים ב־10 ונרשמה ב־1.1.2025, ובמחיר 50 ביוני, תציג 400% בחצי שנה. ([Opening Balance](https://help.sharesight.com/us/opening-balance/)) אפשר לדרוס את מחיר השוק ולהזין מחיר רכישה ממוצע בשדה "Unit/Share price" תחת "Market value", ואז התשואה משקפת עלות אמיתית. (שם) עמוד אחר מציין ש־opening balance מסיר נתוני דיבידנד היסטוריים וחישובי ביצועים לתקופה שלפני התאריך. ([Why your portfolio doesn't match](https://help.sharesight.com/us/my-portfolio-doesnt-match-my-broker-what-to-do/)) ההמלצה לאוסטרליה: 1 ביולי (תחילת שנת מס). (שם)

**3. לצד סנכרון.** המדריך הרשמי מציע זרימה: opening balance בתאריך חיתוך, ומשם עסקאות חדשות בלבד (למשל contract notes במייל). ([Getting started / broker pages](https://www.sharesight.com/us/partners/contract-notes/)) אין מנגנון מיזוג שמתועד: מניעת כפילויות נעשית ידנית (להגדיר תאריך התחלה של ייבוא ליום אחרי העסקה האחרונה), והייבוא באמצעות AI "לא יודע" אם העסקה כבר קיימת. ([Tips to avoid duplicate trades](https://community.sharesight.com/t/tips-to-avoid-duplicate-trades/2173)) כמות גבוהה מדי מוצגת כסימן לכפילות. ([Why your portfolio doesn't match](https://help.sharesight.com/us/my-portfolio-doesnt-match-my-broker-what-to-do/)) התנהגות סנכרון API מול opening balance קיים: לא נמצא מקור.

**4. שדרוג.** אפשר להמיר עסקת Buy ל־Opening balance בעריכת העסקה (הכיוון ההפוך מ"שדרוג"). ([שם](https://help.sharesight.com/us/my-portfolio-doesnt-match-my-broker-what-to-do/)) שדרוג מ־opening balance לעסקאות מלאות: אין תהליך ייעודי; משלימים היסטוריה ידנית או בייבוא. עמוד העזרה לא מתאר כלי המרה (לא נמצא מקור לכלי כזה).

**5. ייבוא המוני.** יש ייבוא CSV ייעודי ל־opening balances: עמודות חובה Opening Balance Date, Instrument Code, Market Code, Quantity, Cost Base; אופציונליות Combined Code, Market Price, Market Price Exchange Rate, Comments. בעת ההעלאה בוחרים פורמט תאריך וממפים עמודות, אחר כך מסך סקירה עם שורות אדומות לשגיאות. עד 2,000 עסקאות בקובץ. ([Bulk import opening balances](https://help.sharesight.com/upload-import-opening-balances/))

**6. חשבונות.** ישות "Portfolio". ההמלצה הרשמית: תיק אחד לכל הברוקרים (עם "custom groups" לפי ברוקר) משום שדוח מס אחד מכסה הכול; תיק לכל ברוקר מסכן עיוות עלות בסיס כשאותה מניה מוחזקת בשני ברוקרים. ריבוי תיקים דורש תוכנית בתשלום. ([Sharesight broker discussions](https://community.sharesight.com/t/using-multiple-brokers-within-the-same-portfolio/1880)) העברת ברוקר באותו תיק: בדרך כלל אין צורך לעשות דבר; להפרדה בין תיקים רושמים Transfer out בתיק הישן ו־Opening balance בחדש. ([Broker transfers](https://help.sharesight.com/how-to-record-share-buybacks-share-transfers-and-broker-transfers-in/))

**7. UX.** הדגשת החשיבות של תאריך (הדוגמה של 400%), "מוצא אחרון" של cost base ‏0 עם המלצה להתייעץ ברואה חשבון. ([Why your portfolio doesn't match](https://help.sharesight.com/us/my-portfolio-doesnt-match-my-broker-what-to-do/)) סימון אזהרה/אומדן בממשק עצמו: לא נמצא מקור.

## Snowball Analytics

**1. מצב ממוצע.** קיים כסוג תיק נפרד: "Holdings" (מול "Transactions"). מזינים כמות ומחיר רכישה ממוצע בלבד; הוצג כ"דרך פשוטה יותר" ב־changelog (אוקטובר 2022). ([Changelog](https://help.snowball-analytics.com/changelog/), [Holdings vs transactions](https://help.snowball-analytics.com/holdings-vs-transactions/))

**2. תאריך וביצועים.** תאריך האחזקה: לא נמצא מקור. בתיק Holdings זמינים: יתרה נוכחית, רווח/הפסד לא ממומש, סטטיסטיקות דיבידנד (תשואה, yield on cost), פיזור, ו־benchmarking מול מדדים. רק בתיק Transactions זמינים: IRR, רווח ממומש, עמלות, היסטוריית שווי וביצועים, והשוואה למדד על בסיס העסקאות שלך. ([Holdings vs transactions](https://help.snowball-analytics.com/holdings-vs-transactions/)) כלומר המוצר מסתיר את מדדי הזמן במקום לאמוד אותם. TWR לא מוזכר.

**3. לצד סנכרון.** סנכרון ברוקר (Yodlee / SnapTrade; חיבור IBKR נייטיבי לפי changelog מינואר 2026) מביא החזקות ועסקאות לילית. ([Getting started](https://help.snowball-analytics.com/welcome/), [Changelog](https://help.snowball-analytics.com/changelog/)) נכסים לא מזוהים מתווספים כ"custom holdings" שאפשר לקשר אחר כך לטיקר (אוגוסט 2023). ([Changelog](https://help.snowball-analytics.com/changelog/)) מה קורה כשאותה מניה קיימת ידנית ומסונכרנת: לא נמצא מקור. בביננס יש בחירה בין התאמת יתרה לארנק לבין חישוב כמויות מעסקאות. (שם)

**4. שדרוג.** לא נמצא מקור למעבר בין Holdings ל־Transactions באותו תיק. ה־changelog מזכיר העברה חלקית של אחזקה בין תיקים (פברואר 2023). ([Changelog](https://help.snowball-analytics.com/changelog/))

**5. ייבוא.** ייבוא CSV/Excel לנכסים מותאמים (אוקטובר 2022), דוחות ברוקר, ייבוא Fidelity (2024), פורמט Wealthsimple חדש (2026). בהעלאת דוחות מוצגת טבלה לבחירת טיקר לשורות לא מזוהות. ([Changelog](https://help.snowball-analytics.com/changelog/))

**6. חשבונות.** ישות "Portfolio"; תיק מורכב (composite) נוצר אוטומטית כשנוספים תיק שני; אפשר להסתיר תיק של חשבון סגור; ניהול מרובה חיבורי ברוקר (נובמבר 2024). ([Changelog](https://help.snowball-analytics.com/changelog/))

**7. UX.** בחירה בין FIFO ל־AVCO שמשפיעה על Average Price, Cost Basis ו־P&L ממומש (דווח ב־changelog). איחוד העמודות Cost basis ו־Average Price בטבלת האחזקות. ([Changelog](https://help.snowball-analytics.com/changelog/))

## Portfolio Performance (קוד פתוח)

**1. מצב ממוצע.** אין מצב ממוצע ייעודי. הפתרון הנהוג: עסקת "Delivery (Inbound)" לכל נייר, כלומר הוספת ניירות לחשבון ניירות בלי השפעה על חשבון המזומן. המדריך: הכניסה "מוסיפה ניירות לחשבון ניירות" והפקדון לא מושפע. ([Transaction reference](https://help.portfolio-performance.info/en/reference/transaction/)) הפורום ממליץ על כך לייבוא של החזקות קיימות. ([Forum](https://forum.portfolio-performance.info/t/guidance-on-creating-new-portfolio-from-csv-containing-existing-holdings/39319)) המחיר הממוצע נגזר מהעסקאות (ממוצע נע/ FIFO, לפי המדריך). ([Securities report](https://help.portfolio-performance.info/en/reference/view/reports/performance/securities/))

**2. תאריך וביצועים.** המשתמש בוחר תאריך (כל עסקה היא עם תאריך). Delivery מוצג בפורום כ"performance neutral" ובדיווח משתמש מייצר Deposit/Removal נוסף בחישוב. ([Forum](https://forum.portfolio-performance.info/t/mutual-fund-transfer/19799/17), דיווח משתמש אחד, לא תיעוד רשמי). בשרשור אחד, ייבוא Buy ללא רישומי מזומן גרם ליתרת מזומן שלילית ולתשואה לא הגיונית (TWROR של 99.79%- באחד המקרים), והמעבר ל־Delivery inbound ניקה את השגיאה. ([Forum](https://forum.portfolio-performance.info/t/guidance-on-creating-new-portfolio-from-csv-containing-existing-holdings/39319)) התנהגות מדויקת של TTWROR/IRR על Delivery: לא נמצא מקור רשמי.

**3. לצד סנכרון.** אין סנכרון ברוקר ישיר (ייבוא קבצים מאצווה). כפילויות: לא נמצא מקור לתיעוד מנגנון.

**4. שדרוג.** אפשר להחליף Delivery ב־Buy בעריכה; אין אשף. הטיפול נעשה ידנית (לא נמצא מקור לכלי).

**5. ייבוא.** אשף CSV בשלושה שלבים, חמישה סוגי ייבוא (Account Transactions, Portfolio Transactions, Securities, Historical Quotes, Securities Account). מיפוי עמודות אוטומטי לפי כותרות, עם אפשרות לשנות ידנית בלחיצה כפולה; כותרות עם תווים נסתרים שוברות מיפוי. ערך בקובץ גובר על בחירת המשתמש. ([CSV import](https://help.portfolio-performance.info/en/reference/file/import/csv-import/))

**6. חשבונות.** מודל כפול: חשבון ניירות (securities account) וחשבון פקדון (deposit); "Security transfer" ו"Transfer between accounts" מופיעים רק כשיש יותר מחשבון אחד. ([Transaction reference](https://help.portfolio-performance.info/en/reference/transaction/))

**7. UX.** פורום: משתמשים חייבים להבין את ההבדל בין Buy ל־Delivery. אין סימון "אומדן".

## Ghostfolio

**1. מצב ממוצע.** אין. הפתרון הנפוץ: עסקת BUY אחת במחיר הממוצע. ה־issue #8466 ("Opening position") מתאר את זה ואת הצורך בסוג פעילות חדש שבו מחיר היחידה ישמש כעלות בסיס (average price, רווחים ממומשים, מס) בעוד הביצועים יחשבו כאילו נקנה במחיר שוק בתאריך. הסטטוס: פתוח, בלי מתחזק שהגיב נכון לתאריך הקריאה. ([Issue 8466](https://github.com/ghostfolio/ghostfolio/issues/8466))

**2. תאריך וביצועים.** תאריך נבחר על ידי המשתמש כחלק מהפעילות. הבעיה המתועדת: ההפרש בין המחיר הממוצע למחיר השוק מופיע כרווח/הפסד מיידי ביום הראשון. ([Issue 8466](https://github.com/ghostfolio/ghostfolio/issues/8466))

**3. לצד סנכרון.** אין סנכרון ברוקר מובנה; כלים קהילתיים (למשל סנכרון IBKR) מייבאים דרך ה־API. ([ghostfolio-ibkr-sync](https://github.com/flowcool/ghostfolio-ibkr-sync)) זיהוי כפילויות בייבוא: קוד שגיאה `IS_DUPLICATE`, עם `dryRun` לתצוגה מקדימה; היו באגים בהיקף הבדיקה (בין חשבונות באותו יום) שתוקנו בשחרורים מאוחרים. ([Issue 7728](https://github.com/ghostfolio/ghostfolio/issues/7728), [Issue 7406](https://github.com/ghostfolio/ghostfolio/issues/7406), [Changelog](https://ghostfol.io/en/about/changelog))

**4. שדרוג.** לא נמצא מקור.

**5. ייבוא.** JSON דרך `/api/v1/import` עם שדות currency, dataSource, date, fee, quantity, symbol, type, unitPrice; סוגי פעילות BUY, SELL, DIVIDEND, FEE, INTEREST, ITEM, LIABILITY. ([README mirror](https://github.com/dtslvr/ghostfolio)) ייבוא CSV מוזכר בממשק; עמודות לפי מדריך צד ג׳: Date, Symbol, Type, Quantity, Unit Price, Fee, Currency, Account (לא אומת מול מקור רשמי). ממירים קהילתיים ל־26 ברוקרים. ([Export-To-Ghostfolio](https://github.com/dickwolff/Export-To-Ghostfolio))

**6. חשבונות.** ישות "Account" עם פעילויות משויכות (שדה Account בייבוא, ובדיקת כפילויות בהיקף חשבון).

**7. UX.** לא נמצא מקור לסימון אומדן; ה־issue מציג את הכאב של "רווח פיקטיבי" בלי פתרון מובנה.

## Kubera

**1. מצב ממוצע.** אין מושג של עלות ממוצעת לנייר. אחזקה = טיקר + כמות נוכחית. את הביצועים מזינים בנפרד כ"Cash In" / "Cash Out" או כ־"Cost Basis" בלשונית Returns. ([Transactions](https://help.kubera.com/article/96-transactions-for-my-investments), [IRR](https://help.kubera.com/article/79-irr-of-my-investment-in-kubera)) המדריך מציע להתחיל בעלות הבסיס הנוכחית כרשומת Cash In ראשונה. ([Import past transactions](https://help.kubera.com/article/120-how-to-import-my-brokerage-transactions))

**2. תאריך וביצועים.** לכל רשומת Cash flow נדרש תאריך. IRR מחושב מתזרים ומשווי נוכחי; עד שנה מוצג ROI ואחריה IRR (ובתקופות 1Y/YTD/QTD נשאר ROI). יש benchmarking מול מדדים. ([IRR](https://help.kubera.com/article/79-irr-of-my-investment-in-kubera), [ROI vs IRR](https://help.kubera.com/article/155-why-is-kubera-showing-roi-instead-of-irr-for-some-of-my-investments-is-it-a-bug)) איזה תאריך לרשום ל־cost basis: לא נמצא מקור. Cost basis דורש עדכון ידני אחרי כל הפקדה/משיכה (לכן Cash flow ברירת המחדל).

**3. לצד סנכרון.** אם חשבון מחובר מספק cost basis, הוא מוצג והמלצה לשמור אותו. ([IRR](https://help.kubera.com/article/79-irr-of-my-investment-in-kubera)) כפילויות ידני/מסונכרן: לא נמצא מקור.

**4. שדרוג.** אפשר להוסיף רשומות Cash flow בכל עת; אין עסקאות לפי נייר, ולכן אין "שדרוג" במובן שלנו.

**5. ייבוא.** "AI Import" מדוח/קובץ ברוקר לטבלת Cash Flow (דורש רק תאריך וסכום). פורמטים/מגבלות: לא נמצא מקור בדף שנבדק. ([Import past transactions](https://help.kubera.com/article/120-how-to-import-my-brokerage-transactions))

**6. חשבונות.** מודל שווי נקי: נכסים מכל סוג, כל נכס עם Cash flow משלו.

**7. UX.** הניסוח ברירת המחדל מעודד "סכום כולל במקום עסקה"; לדוגמה סיכום חודשי במקום 20 עסקאות. ([Import past transactions](https://help.kubera.com/article/120-how-to-import-my-brokerage-transactions))

## Empower (Personal Capital לשעבר)

**1. מצב ממוצע.** קיים: "Manual Investment Holdings" account. אחרי יצירת חשבון: "Add Holding" ועריכת Description, Shares ו־Cost Basis לכל אחזקה (שדה אחד לאחזקה). ([Add Manual Investments Holdings](https://support-personalwealth.empower.com/hc/en-us/articles/201169980-Add-Manual-Investments-Holdings), נשען על תקציר חיפוש; הדף חסם משיכה) ערך בשדה הטיקר שאינו טיקר ציבורי יוצר אחזקה פרטית שמחירה נערך באינטרנט בלבד. (שם)

**2. תאריך וביצועים.** תאריך: לא נמצא מקור. מקור תמיכה אומר שביצועים תלויים באגרגציה מוצלחת ובדיוק העסקאות והיתרות המדווחות. ([Performance graph](https://support-personalwealth.empower.com/hc/en-us/articles/218209787-Why-does-your-performance-graph-not-match-the-performance-from-my-institution)) לגבי חשבונות ידניים: לא נמצא מקור על הכללה בניתוח ביצועים; יש סימון "Exclude from Investment and Planning tools" ברמת חשבון. ([Missing from graph](https://support-personalwealth.empower.com/hc/en-us/articles/360000502068-Why-Are-My-Investment-Accounts-Missing-from-the-Portfolio-Graph)) ביצועים אינם מושלמים לאחור: לחשבון סגור נתוני עבר אינם מוזנים (0 בתאריכים). ([Closed accounts](https://support-personalwealth.empower.com/hc/en-us/articles/360050987994-Managing-Closed-Accounts))

**3. לצד סנכרון.** חשבון ידני הוא חשבון נפרד מחשבון מחובר, ולכן אין התנגשות באותו חשבון; מיזוג בין חשבונות: לא נמצא מקור.

**4. שדרוג.** אין (אין עסקאות בחשבון ידני) — לא נמצא מקור לכלי.

**5. ייבוא.** לא נמצא מקור לייבוא CSV.

**6. חשבונות.** חשבון הוא ישות מרכזית (Net Worth), מחובר או ידני, עם אפשרות הסתרה מכלי ההשקעות.

**7. UX.** תיאור מקור אחד: עריכת מחיר לאחזקה בלי טיקר ניתנת רק באינטרנט, לא בנייד. ([Tracking holdings without ticker](https://support-personalwealth.empower.com/hc/en-us/articles/360011340474-Tracking-holdings-without-a-ticker-symbol-in-a-manual-investment-account))

## Delta (by eToro)

**1. מצב ממוצע.** לא נמצא מקור שמאשר הזנת כמות + עלות ממוצעת בלי עסקה. ההזנה הידנית מבוססת עסקה: סוג נכס, נכס, Buy/Sell, price, amount, fees, ובנוסף "Additional Options" (בורסה/ברוקר, הערות). ([Add a manual transaction](http://support.delta.app/en/articles/1428126-how-to-add-a-manual-transaction)) המחיר הממוצע מוצג כנגזרת. ([Benzinga review](https://www.benzinga.com/money/delta-crypto-tracker-by-etoro-review))

**2. תאריך וביצועים.** הדף לא מתאר שדה תאריך (לא נמצא מקור). יש מתג שמחליט אם העסקה מנכה/מוסיפה למזומן זמין. (שם)

**3. לצד סנכרון.** אתר המוצר: חיבור חשבונות לסנכרון אוטומטי + עסקאות ידניות לנכסים שאינם נמעקים. ([Delta features](https://delta.app/en/features)) מיזוג/כפילויות: לא נמצא מקור.

**4. שדרוג.** לא רלוונטי (תמיד עסקאות).

**5. ייבוא.** ייבוא CSV לפי תבנית Delta או פורמט מקור נתמך (למשל Trading 212, Yahoo Finance). אפשר לראות ייבואים קודמים, להחליף או לבטל ייבוא שלם. ([Import CSV](https://support.delta.app/en/articles/9788147-how-to-import-and-export-your-data-to-csv), נשען על תקציר חיפוש)

**6. חשבונות.** ישות "Portfolio" שאליה מייבאים; בחירת התיק לפני ייבוא. ([Import CSV](https://support.delta.app/en/articles/9788147-how-to-import-and-export-your-data-to-csv))

**7. UX.** בחינת צד שלישי: תשואה פשוטה מטעה אם מושכים כסף (לא מקור רשמי).

## Stock Events

**1. מצב ממוצע.** קיים: "Simple mode" — כמות כוללת ועלות ממוצעת, נוצר מייבוא צילומי מסך ("Import holdings from screenshots"). ([Screenshots](https://stockevents.app/en/help/import-holdings-from-screenshots)) את העלות הממוצעת אי אפשר לערוך במסך הסקירה, רק אחרי הייבוא במסך האחזקה; באחזקה קיימת היא מתעדכנת רק אם זוהתה עלות חיובית. (שם)

**2. תאריך וביצועים.** צילום מצב ("snapshot"), בלי היסטוריית עסקאות. תאריך וביצועים: לא נמצא מקור. (שם)

**3. לצד סנכרון.** סנכרון ברוקר הוא תוסף בתשלום (SnapTrade), לפי ביקורות צד שלישי. ייבוא עסקאות אפשרי רק ל־watchlist ידני, לא ל־watchlist מסונכרן או "Combined View". ([Import transactions](https://stockevents.app/en/help/import-transactions)) כלומר הפרדה לפי רשימות. בייבוא צילום מסך, אחזקות שאינן בצילום נשמרות. ([Screenshots](https://stockevents.app/en/help/import-holdings-from-screenshots))

**4. שדרוג.** ה־Simple mode מופנה לייבוא עסקאות לצורך היסטוריה; כלי המרה: לא נמצא מקור. ההנחיה בייבוא: מכירה בלי קנייה קודמת לא נחסמת אך עלולה לתת כמויות/עלות לא מדויקות, ולכן ממליצים על "opening Buy" לכל סימבול. ([Import transactions](https://stockevents.app/en/help/import-transactions))

**5. ייבוא.** CSV (פסיק או נקודה־פסיק) או XLSX (גיליון ראשון); עמודות: Symbol, Date, Quantity, Price, Price Currency, Fees Percentage, Fees Amount, Fees Currency, To Cash; כמות שלילית = מכירה; מספר פורמטי תאריך; זיהוי אוטומטי של Trading 212; "AI Smart Import" לברוקרים אחרים (בלי עמלות). שגיאות: סימבולים לא מזוהים וכן "Rows we couldn't process". כפילויות: שורה זהה לפי Symbol, Date, Quantity, Price לא מיובאת שוב; יש אפשרות למחוק עסקאות קיימות לפני ייבוא. ([Import transactions](https://stockevents.app/en/help/import-transactions))

**6. חשבונות.** ישות watchlist/portfolio, ו"Combined View" שמאחד.

**7. UX.** הודעת "Some symbols will be skipped" במסך הסקירה; שורות מזומן מסומנות אוטומטית כ־Ignored; כפתור "Ignore All and Import". ([Screenshots](https://stockevents.app/en/help/import-holdings-from-screenshots))

## Simply Wall St (Portfolio)

**1. מצב ממוצע.** קיים כ"Holdings portfolio": "Create portfolio manually", "Add Holding manually", מזינים טיקר, מספר מניות ו"Average Price" (מחושב מעלות כוללת כולל עמלות חלקי מניות). ([Creating a Manual Portfolio](https://support.simplywall.st/hc/en-us/articles/17974284922255-Creating-a-Manual-Portfolio), נשען על תקציר חיפוש; הדף חסם משיכה)

**2. תאריך וביצועים.** תאריך: לא נמצא מקור. בתיק Holdings נעקב רק רווח לא ממומש ו"ניתוח תשואות פחות מפורט". (שם) בתגובת החברה ב־Trustpilot: המעקב בתיקים מקושרים/ידניים־Holdings מבוסס על מחיר ממוצע כי אין גישה להיסטוריית עסקאות. ([Trustpilot](https://www.trustpilot.com/review/simplywall.st?b=MTYxNjgyOTUwNTAwMHw2MDVlZGM0MWY4NWQ3NTA4NzAzN2ViOWM))

**3. לצד סנכרון.** תיק מקושר (Plaid/SnapTrade) לא מייבא היסטוריית עסקאות, ולכן התשואות מבוססות על האחזקות הנוכחיות ונתוני עלות. ([Linking Your Portfolio](https://support.simplywall.st/hc/en-us/articles/17987954727311-Linking-Your-Portfolio-to-Simply-Wall-St)) שני סוגי התיקים נפרדים (מקושר / ידני).

**4. שדרוג.** לפי התמיכה אפשר להמיר Holdings ל־Transactions portfolio מאוחר יותר (לפי תקציר חיפוש; התהליך המדויק לא נמצא). ([Creating a Manual Portfolio](https://support.simplywall.st/hc/en-us/articles/17974284922255-Creating-a-Manual-Portfolio))

**5. ייבוא.** תיק Transactions נבנה מייבוא קובץ (CSV, XLS, XLSX, PDF), הדבקה מגיליון או הזנה ידנית; כל רשומה: טיקר, סוג, תאריך, מחיר, כמות. יש מאמר "Bulk Add Transactions" שלא נטען. ([Creating a Manual Portfolio](https://support.simplywall.st/hc/en-us/articles/17974284922255-Creating-a-Manual-Portfolio))

**6. חשבונות.** ישות "Portfolio" לפי סוג: Linked, Holdings, Transactions.

**7. UX.** הנוסחה לחישוב ממוצע מוצגת בעזרה (דוגמה עם עמלה). (שם)

## טבלת סיכום

| מוצר | מצב ממוצע | תאריך | ביצועים עם ממוצע | לצד סנכרון | שדרוג לעסקאות | ייבוא |
|---|---|---|---|---|---|---|
| Sharesight | "Opening balance" (כמות + עלות בסיס) | המשתמש בוחר | נחשב לפי מחיר שוק בתאריך (או מחיר שהוזן); נתוני עבר נעלמים; MWR | opening balance ואז עסקאות מאותו תאריך; כפילויות ידנית | אין כלי; השלמה ידנית | CSV ייעודי ל־opening balances, מיפוי, סקירה |
| Snowball Analytics | תיק "Holdings" | לא נמצא מקור | זמין: לא ממומש, דיבידנדים, benchmarking; מוסתר: IRR, היסטוריית ביצועים | לא נמצא מקור על כפילויות | לא נמצא מקור | CSV/Excel, דוחות ברוקר |
| Portfolio Performance | "Delivery (Inbound)" | המשתמש בוחר | התנהגות מסובכת, דיווחי משתמשים | אין סנכרון ישיר | ידני | אשף CSV, מיפוי |
| Ghostfolio | BUY בודד (עקיף); issue פתוח לסוג "Opening position" | המשתמש בוחר | רווח/הפסד פיקטיבי ביום הראשון | `IS_DUPLICATE` + dry run | לא נמצא מקור | JSON/CSV וממירי קהילה |
| Kubera | אין; Cost Basis או Cash In | לכל Cash flow | IRR מתזרים; ROI עד שנה | מציג cost basis מהחיבור | לא רלוונטי | AI Import ל־Cash Flow |
| Empower | "Manual Investment Holdings" + Cost Basis | לא נמצא מקור | לא נמצא מקור | חשבון נפרד | אין | לא נמצא מקור |
| Delta | לא נמצא מקור (עסקה בלבד) | לא נמצא מקור | לא נמצא מקור | סנכרון + ידני בתיק | לא רלוונטי | CSV, ביטול ייבוא |
| Stock Events | "Simple mode" (מצילום מסך) | snapshot | לא נמצא מקור | רשימות נפרדות | לא נמצא כלי | CSV/XLSX, Smart Import, דילוג על כפילויות |
| Simply Wall St | "Holdings portfolio" (Average Price) | לא נמצא מקור | רק רווח לא ממומש | תיק מקושר נפרד | אפשרי לפי תמיכה | CSV/XLS/XLSX/PDF |

## דפוסים שחוזרים

1. **שני סוגי אחזקה שמופרדים במפורש.** Snowball ו־Simply Wall St מפרידים בין תיק Holdings לתיק Transactions, ו־Stock Events בין Simple mode לעסקאות. ההפרדה היא ברמת התיק, לא באותה אחזקה. ([Holdings vs transactions](https://help.snowball-analytics.com/holdings-vs-transactions/))
2. **מי שמאפשר ממוצע מסתיר או מחליש מדדי זמן.** Snowball שומר IRR והיסטוריית ביצועים רק לתיק עסקאות; Simply Wall St מציג רק רווח לא ממומש. זה שונה מאומדן מסומן — כמעט אין מוצר שמציג אומדן עם תווית.
3. **הפתרון היחיד שמחשב תשואה עם ממוצע הוא Sharesight:** מחיר שוק בתאריך הפתיחה כבסיס לתשואה, ועלות ממוצעת רק כדריסה אופציונלית. הוא מזהיר שהתאריך משנה את התוצאה.
4. **ללא תכונה ייעודית, משתמשים מייצרים "עסקת פתיחה" מלאכותית** (Ghostfolio, Portfolio Performance), ומקבלים עיוותים: רווח פיקטיבי ביום הראשון או תזרים מזומנים שגוי. ה־issue ב־Ghostfolio מבקש בדיוק הפרדה בין עלות בסיס לבין בסיס ביצועים.
5. **הפרדה בין "עלות בסיס" (מס, רווח ממומש) ל"בסיס ביצועים" (מחיר שוק בתאריך).** זה הרעיון המשותף ל־Sharesight ולהצעה ב־Ghostfolio.
6. **כפילויות מול סנכרון נפתרות בעיקר ברמת התהליך ולא בקוד:** תאריך חיתוך (Sharesight), רשימות נפרדות (Stock Events), חשבונות נפרדים (Empower, Simply Wall St), או זיהוי כפילות לפי שדות (Stock Events: Symbol/Date/Quantity/Price; Ghostfolio: `IS_DUPLICATE`). אף מוצר לא מתעד מיזוג אוטומטי של אחזקה ידנית עם מסונכרנת.
7. **ייבוא המוני נעשה לרוב עם תבנית ומסך סקירה לפני אישור.** Sharesight (שורות אדומות), Stock Events (unresolved / "couldn't process"), Delta (אפשרות לבטל ייבוא שלם). שיטות AI למיפוי: Stock Events ו־Kubera.
8. **תבניות opening ייעודיות.** לפחות מוצר אחד (Sharesight) מציע תבנית CSV נפרדת ל־opening balances, עם עמודות מצומצמות (תאריך, קוד, כמות, עלות).
9. **שדרוג אחזקה לעסקאות כמעט לא נתמך במפורש.** נמצא רק אצל Simply Wall St (לפי תקציר חיפוש). בשאר: השלמה ידנית, או מחיקה והזנה מחדש.
10. **ניסוח זהיר סביב תאריך ועלות:** המלצה על תאריך חיתוך טבעי (תחילת שנת מס ב־Sharesight), נוסחת ממוצע כולל עמלות (Simply Wall St), ומוצא אחרון של עלות 0 עם אזהרה (Sharesight).
