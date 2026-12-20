# 03 — הדפוס "יתרת פתיחה" (Opening Balance) באחזקה לפי מחיר ממוצע

מסמך מחקר (רשת בלבד, ללא שינוי קוד). מטרה: להבין איך מוצרי ניהול תיק מקצועיים מייצגים אחזקה קיימת בלי היסטוריית עסקאות, ומה כדאי לאמץ אצלנו. כל הניסוחים הם תיאור התנהגות במילים שלנו.

## תקציר מנהלים

- הדפוס הנפוץ הוא **עסקה סינתטית אחת** בתאריך שרירותי שהמשתמש בוחר, עם כמות ועלות. ב־Sharesight היא נקראת "Opening balance", ב־Portfolio Performance מקבילה לה "Delivery (Inbound)", וב־Quicken הגישה שונה לגמרי ("Placeholder").
- **המחיר לצורכי תשואה** ב־Sharesight הוא שער השוק בתאריך הפתיחה, לא העלות הממוצעת. העלות המקורית נשמרת בנפרד לצורכי מס (דוח רווח הון). זה ההבדל המרכזי שכדאי לאמץ.
- עסקת פתיחה היא **תזרים חיצוני** (כניסת הון), לא "קנייה מתוך מזומן". מוצרים שמתייחסים אליה כניטרלית לתשואה נמנעים מקפיצה מלאכותית בגרף.
- כשמתגלה היסטוריה אמיתית קודמת: Sharesight מתריע על אי־התאמה ומאפשר תיקון; הפתרון המעשי הוא להזיז את תאריך הפתיחה אחורה ולעדכן עלות. לא נמצא מקור לשכבה ש"מתכווצת" אוטומטית.
- **המלצה:** תאריך פתיחה שנבחר על ידי המשתמש (ברירת מחדל: היום, עם אפשרות עריכה), מחיר שוק לתשואה + עלות ממוצעת למס ולרווח לא ממומש, סימון בולט "אומדן", ואזהרת כפילות כשנוספות עסקאות לפני התאריך.

## 1. איך מוצרים מממשים עסקה סינתטית אחת

### Sharesight — "Opening balance"
- סוג עסקה ייעודי ברמת האחזקה. המשתמש מזין כמות ועלות (ממוצעת או כוללת) ובוחר תאריך. אפשר גם להמיר עסקת קנייה קיימת ל"Opening balance" בעריכה. מקור: [Sharesight — Opening balance](https://help.sharesight.com/opening-balance/), [בלוג: Portfolio setup tip #1](https://www.sharesight.com/blog/scrap-those-new-years-resolutions-and-get-real-portfolio-setup-tip-1-opening-balances-manual-entry-are-your-best-friend).
- **התאריך:** המשתמש בוחר, והוא יכול להיות שרירותי. התיעוד מזהיר שמכיוון ש־Sharesight משתמש בתשואה משוקללת־כסף, התאריך משפיע על התשואה: תאריך קרוב עם פער גדול בין עלות לשוק עלול להציג תשואה גבוהה בהרבה מהאמיתית. מקור: [עמוד Opening balance](https://help.sharesight.com/opening-balance/).
- **המחיר:** לחישוב רווח הון בתשואה משתמשים בשער השוק של יום הפתיחה ולא בעלות הממוצעת, כדי לא לעוות את התשואה; אפשר לעקוף ולהזין ידנית ממוצע. המשפט המרכזי בתיעוד, בפרפראזה: שער השוק נבחר כדי שלא להטות את חישובי התשואה. העלות המקורית משמשת בדוח רווח הון (CGT) כשמוסיפים מכירה. מקורות: [Opening balance](https://help.sharesight.com/opening-balance/), [שיטת חישוב הביצועים](https://help.sharesight.com/performance_calculation_method/).
- **תאריך ברמת האחזקה, לא התיק:** לכל אחזקה תאריך פתיחה משלה. מקור: חיפוש בתיעוד Sharesight (ראו [עמוד העזרה](https://help.sharesight.com/opening-balance/) ו[Bulk import](https://help.sharesight.com/upload-import-opening-balances)).
- **נתונים היסטוריים:** לפי תקציר שהתקבל מהחיפוש, יתרת פתיחה "מסירה" נתוני דיבידנד היסטוריים וחישובי ביצועים מלפני התאריך, כי ההיסטוריה המלאה לא ידועה. מקור: [עמוד העזרה](https://help.sharesight.com/my-portfolio-doesnt-match-my-broker-what-to-do/) (נאמר בתוצאת חיפוש; לא אומת בקריאה ישירה של הטקסט).
- **היעדר היסטוריה מלאה:** התיעוד מודה שהעלות תהיה אומדן, ובמקרה קיצון אפשר להזין עלות אפס. מקור: [Sharesight — setting up holdings](https://help.sharesight.com/setting-up-your-holdings/).
- **ייבוא מרוכז:** קובץ עם תאריך פתיחה, סמל, עלות וכמות. מקור: [Bulk import opening balances](https://help.sharesight.com/upload-import-opening-balances).

### Portfolio Performance — "Delivery (Inbound)"
- העברת ניירות פנימה בלי תנועת מזומן. לפי התיעוד, קנייה דומה להעברה פנימה, אך הכסף יוצא מתוך התיק עצמו; העברה פנימה היא תזרים חיצוני. רק כשקנייה מלווה בהפקדה באותו יום ובאותו סכום אין הבדל בתשואה. מקור: [system overview](https://help.portfolio-performance.info/en/concepts/system-overview).
- אי־אפשר להזין שווי אפס: הביצועים של נייר כזה "אסטרונומיים". מקור: [פורום PP](https://forum.portfolio-performance.info/t/espp-bonus-inbound-delivery/33289).
- המלצת קהילה למי שלא יודע תאריך רכישה: עסקת קנייה בתאריך שנבחר, בכמות ובערך הקנייה לפי הברוקר. מקור: [פורום PP](https://forum.portfolio-performance.info/t/how-to-add-securities-when-you-dont-know-the-buying-date/29962). בשרשור אחר נאמר שחייבים לבחור תאריך סביר לממוצע, אחרת קשה מאוד לעקוב אחר ביצועים. מקור: [פורום PP](https://forum.portfolio-performance.info/t/importing-an-old-security-account-with-average-purchase-prices/28768) (כפי שסוכם בתוצאת חיפוש).

### Stockevents
- מומלץ להוסיף עסקת קנייה יחידה בכמות הנוכחית, בעלות הממוצעת, ובתאריך שלפני תאריכי אקס־דיבידנד שרוצים לספור (לפי תוצאת חיפוש; הטקסט לא אומת בדף עצמו). מקור: [Stockevents — display options](https://stockevents.app/en/help/understand-holdings-display-options-and-performance-calculation).

### GnuCash
- אין לשונית יתרת פתיחה לחשבון מניות. מזינים עסקה שמקבילה לרכישה מול חשבון הון "Opening Balances". הוצע לקבוע את היתרה לפי מחיר הרכישה המקורי ולא לפי השווי הנוכחי, אחרת אי אפשר לעקוב אחר רווחי הון. מקורות: [מדריך GnuCash](https://code.gnucash.org/docs/C/gnucash-guide/invest-buy-stock1.html), [רשימת התפוצה](https://lists.gnucash.org/pipermail/gnucash-user/2018-June/077465.html).

### Snowball Analytics ו־Simply Wall St (גישה של "אחזקות בלבד")
- Snowball מציע שני סוגי תיק. בתיק "Holdings" מזינים רק כמות; יש רווח לא ממומש, תחזיות דיבידנד והשוואה למדד, אבל IRR ורווח ממומש זמינים רק בתיק "Transactions". מקור: [Snowball — Holdings vs Transactions](https://help.snowball-analytics.com/holdings-vs-transactions/).
- Simply Wall St: תיק אחזקות מראה מה יש לך, בלי היסטוריה לביצועים מפורטים; התשואה הבסיסית מבוססת על מחיר ממוצע מהברוקר. מקור: [Simply Wall St](https://support.simplywall.st/hc/en-us/articles/14043205549071-Which-Portfolio-Method-is-Best-for-You) (לפי תוצאת חיפוש).

### מוצרים שלא נמצא עליהם מקור
Ghostfolio (טיפול בהעברה פנימה/ללא תאריך), Wealthfolio, Parqet, Getquin, Kubera, Banktivity, Moneydance, Morningstar: **לא נמצא מקור** בחיפושים. הדוגמה היחידה שנמצאה מ־Ghostfolio היא ש־ה־API של הייבוא דורש שדה תאריך לכל פעילות ([מאגר Ghostfolio](https://github.com/ghostfolio/ghostfolio)) — כלומר אין שם אחזקה ללא תאריך, אבל זו מסקנה מדוגמת הקלט בלבד.

### איך זה מוצג ומסומן
- מהמקורות שנמצאו לא עולה תיאור ברור של תצוגת רשימת העסקאות ב־Sharesight (נאמר במפורש בתיעוד שהעמוד לא מפרט): **לא נמצא מקור**. ב־Quicken, לעומת זאת, ה־Placeholder מופיע בסעיף נפרד ברשימה, בלי תאריך ובלי מחיר (ראו סעיף 3).
- סימון "אומדן": לא נמצא מוצר שמסמן זאת במפורש מעבר לסוג עסקה ייעודי. זה פער שאפשר לנצל אצלנו.

## 2. כשמתגלות עסקאות אמיתיות קודמות לתאריך הפתיחה

| מוצר | התנהגות מתועדת | מקור |
|---|---|---|
| Sharesight | אם הוזנו עסקאות לפני תאריך הפתיחה, המערכת מודיעה על אי־ההתאמה ומאפשרת עריכה. מילוי היסטוריה אחורה אפשרי רק בין תאריך הפתיחה להיום; כדי לכלול קודם, מזיזים את תאריך הפתיחה אחורה ומתאימים עלות. כל נתוני הביצועים מתעדכנים אוטומטית. | [בלוג](https://www.sharesight.com/blog/portfolio-setup-tip-2-opening-balances-bulk-upload-are-also-your-best-friend), [עמוד Hatch](https://help.hatchinvest.nz/en/articles/7061900-why-are-my-hatch-trades-made-before-my-sharesight-opening-balance-not-syncing-on-my-sharesight) |
| Sharesight + ברוקר מסנכרן | ברוקר שמסנכרן עסקאות לא מסנכרן אחורה מלפני תאריך הפתיחה. הפתרון המוצע: להתאים ידנית את יתרת הפתיחה. | [Hatch](https://help.hatchinvest.nz/en/articles/7061900-why-are-my-hatch-trades-made-before-my-sharesight-opening-balance-not-syncing-on-my-sharesight) |
| Quicken | ה־Placeholder מתכווץ: ככל שמוזנות עסקאות חסרות, ספירת המניות שלו יורדת עד אפס. מומלץ למחוק אותו ולהזין מחדש כדי למנוע התאמות יתרה בלתי צפויות. | [Quicken Windows](https://info.quicken.com/win/about-placeholder-entries) |
| GnuCash, PP | אין מנגנון אוטומטי; העסקאות הן רשומות רגילות והמשתמש אחראי למחוק או לתקן את זו הסינתטית. | [מדריך GnuCash](https://code.gnucash.org/docs/C/gnucash-guide/invest-buy-stock1.html) |

**מסקנה:** יש שלוש אסטרטגיות: (א) אזהרה והחלטה של המשתמש (Sharesight), (ב) שכבה שמתכווצת אוטומטית (Quicken), (ג) אחריות ידנית. לא נמצא מוצר שמבצע "החלפה שקטה". לגבי אזהרת כפילות כללית: **לא נמצא מקור** נוסף.

## 3. "Placeholder entries" של Quicken

- **מה זה:** כשהכמות ברשימת העסקאות לא תואמת את הכמות בחשבון, Quicken מוסיף ערך מילוי להפרש. הוא מציג שם נייר וכמות, בלי תאריך ובלי מחיר, ומופיע בסעיף נפרד ברשימה. מקור: [Quicken — about placeholder entries](https://info.quicken.com/win/about-placeholder-entries).
- **סיבות ליצירה:** בחירה להזין רק אחזקות בעת הוספת החשבון; הזנת היסטוריה חלקית; תקופה קצרה מדי; פער ארוך בין הורדות. מקור: אותו עמוד.
- **למה זה בעייתי (כפי שדווח):**
  1. אין בהם נתוני עלות, ולכן אי אפשר לחשב רווח מדויק; הם אינם שמישים בדוחות ביצועים ובכלי תכנון מס. מקורות: [Quicken Windows](https://info.quicken.com/win/about-placeholder-entries), [Quicken Mac](https://info.quicken.com/mac/resolving-missing-cost-basis-placeholders).
  2. פתרון "Estimate Average Cost" מתקן דוחות ביצועים, אך עדיין אין רשומת עלות מלאה לצורכי מס, וה־Placeholder נשאר. מקור: [Quicken Mac](https://info.quicken.com/mac/resolving-missing-cost-basis-placeholders).
  3. מבלבלים אותם עם עלות 0.00 דולר, שנובעת מעסקה קיימת שחסרה בה עלות. מקור: [Quicken Mac support](https://www.quicken.com/support/mac/resolving-placeholders-and-usd0-00-cost-basis-in-quicken-for-mac/).
  4. משתמש בקהילה דיווח שגם אחרי הזנת עלות ותאריך לשותפות שנרכשה על ידי נאמנות, הערך המשיך להיחשב Placeholder; לא נמצא תיקון מאושר. מקור: [קהילת Quicken](https://community.quicken.com/discussion/7921853/making-stock-entries-acquired-from-a-trust).
- **לקח לנו:** Placeholder שנוצר בשקט ובלי תאריך הוא בדיוק הכשל שאנחנו רוצים להימנע ממנו. לא ליצור "פער" אוטומטי; כן ליצור רשומה גלויה, עם תאריך, ועם סימון שאפשר לפתור.

## 4. "העברה פנימה" (transfer in / delivery) מול "קנייה"

- ההבדל המהותי הוא **מקור הכסף**. קנייה מוציאה מזומן מתוך התיק (תנועה פנימית), ולכן היא לא משנה את הערך הכולל ואינה תזרים חיצוני. העברה פנימה מכניסה ערך חדש מבחוץ, ולכן היא תזרים חיצוני. מקור: [Portfolio Performance — system overview](https://help.portfolio-performance.info/en/concepts/system-overview).
- בחישוב TWR תזרימים נכנסים נספרים כאילו הגיעו בתחילת היום ותזרימים יוצאים בסופו; הנוסחה היומית היא (MVE + CFout) / (MVB + CFin). מקור: [PP — time-weighted](https://help.portfolio-performance.info/en/concepts/performance/time-weighted).
- ב־IRR/XIRR כל כניסה מקבלת תאריך וסכום, ושווי הנייר שנכנס הוא "הפקדה" בתאריך הפתיחה. מקור: [PP — money-weighted](https://help.portfolio-performance.info/en/concepts/performance/money-weighted).
- בפורום PP דווח שהעברה פנימה נחשבת "ניטרלית לביצועים" ולכן לא משפיעה על התשואה הכללית. מקור: [פורום PP](https://forum.portfolio-performance.info/t/inbound-delivery-is-considered-performance-neutral/12795).
- מסקנה: אם עסקת הפתיחה הסינתטית תוצג כ"קנייה" והמזומן לא קיים בתיק, יתקבל מזומן שלילי או תשואה מעוותת. לכן עדיף סוג עסקה נפרד שמתנהג כהעברה פנימה (תזרים חיצוני בתאריך הפתיחה).
- הערה: IBKR מציין שבהעברת פוזיציות בלי עלות מקורית, מקצים עלות ברירת מחדל ותאריך רכישה = תאריך ההעברה. מקור: [IBKR — Position Transfer Cost Basis](https://www.interactivebrokers.co.uk/en/software/amcsh/PositionTransferCostBasis.html) (לפי תוצאת חיפוש; הדף חסם קריאה ישירה). אותו עיקרון מבוקש אצלנו: תאריך = יום ההעברה/הפתיחה.

## 5. המלצה לנו

### תאריך ברירת מחדל
- ברירת מחדל: **התאריך שבו המשתמש מזין את האחזקה (היום)**, ניתן לעריכה. סיבה: זה התאריך היחיד שהנתונים עליו אמינים (כמות ושער שוק ידועים), והוא מונע המצאת היסטוריה. PP ו־Sharesight מאפשרים בחירה חופשית; IBKR משתמש בתאריך ההעברה.
- לאפשר "תאריך מוקדם יותר" אם המשתמש יודע, עם אזהרה שתאריך רחוק מבלי שיש נתוני עלות שמתאימים לו מעוות את הדיבידנדים (אם נחשבים מאז) ואת ה־XIRR.
- להשאיר כללי זהירות: לפי Sharesight, תאריך קרוב בשילוב פער גדול בין עלות לשוק מנפח את התשואה המוצגת.

### מחיר
- **לתשואה (TWR, גרף, XIRR, מדד):** שער השוק של יום הפתיחה (כמו Sharesight), כדי שהערך ההתחלתי יהיה הערך האמיתי ביום ההוא ולא קפיצה מלאכותית.
- **לרווח לא ממומש ולמס:** העלות הממוצעת שהמשתמש הזין, נשמרת כשדה נפרד.
- אסור לאפשר עלות 0 בלי אזהרה (בעיה מתועדת ב־PP ו־GnuCash: רווח "אסטרונומי" או הפסד מלא).

### סימון
- סוג עסקה ייעודי בשם ברור ("יתרת פתיחה" / "אחזקה לפי ממוצע") ברשימת העסקאות, עם תג "אומדן", ושורה גלויה (לא נסתרת כמו Placeholder).
- פעולת "פתרון": המרה לקנייה אמיתית כשהמשתמש מוסיף תאריך ועלות, או הזזת התאריך אחורה (כמו Sharesight).
- כשמתגלות עסקאות אמיתיות לפני תאריך הפתיחה: אזהרת כפילות עם שלוש בחירות: להזיז את תאריך הפתיחה אחורה ולהתאים כמות, לצמצם את כמות הפתיחה בכמות שנקנתה (התנהגות דמוית Quicken), או להשאיר ולהתעלם.

### השלכות מס בישראל
- רווח הון ריאלי בניירות ערך (ישראליים וזרים) מוטל בשיעור 25% בכפוף לתוספות (כגון מס יסף), ומחושב מול עלות מקורית; בניירות זרים הצמדה היא לפי שער מטבע ולא מדד. מקורות: [IBI — מיסוי שוק ההון](https://www.ibi.co.il/trade/stock-market-taxation/), [PwC Israel — Income determination](https://taxsummaries.pwc.com/israel/individual/income-determination).
- בעת מכירה חלקית חל FIFO — המוקדם נמכר ראשון. מקור: [IBI](https://www.ibi.co.il/trade/stock-market-taxation/). לכן **תאריך רכישה ועלות מקורית משפיעים ישירות על המס**, ואחזקה "לפי ממוצע" עם תאריך שרירותי עלולה לשבש את סדר ה־FIFO.
- רשות המסים מציעה טפסים (746–748) לקביעת עלות נייר ערך, אך הם מיועדים לנייר סחיר בבורסת ת"א בידי יחיד לצורך ניכוי במקור, ולא לניירות זרים. מקור: [רשות המסים — הנחיה](https://www.gov.il/BlobFolder/dynamiccollectorresultitem/incometax-info-19052025/he/IncomeTax_incometax-info-19052025.pdf).
- כשחסרה עלות מקורית בנייר זר: **לא נמצא מקור** רשמי. יש לאמת מול יועץ מס.
- המסקנה לאפליקציה: לא להציג חישוב מס מדויק לאחזקה לפי ממוצע; להציג הערכה עם תווית "אומדן, לא ייעוץ מס", ולדרוש תאריך ועלות אמיתיים לפני דוח מס (למשל ייצוא לדיווח חצי־שנתי על ניירות זרים — [מידע כללי](https://www.bshcpa.co.il/%D7%93%D7%99%D7%95%D7%95%D7%97-%D7%97%D7%A6%D7%99-%D7%A9%D7%A0%D7%AA%D7%99-%D7%A8%D7%95%D7%95%D7%97%D7%99-%D7%94%D7%95%D7%9F/)).

### ניסוח מוצע לאישור
"אחזקה לפי מחיר ממוצע נרשמת כיתרת פתיחה בתאריך ההזנה: כניסת הון בשער השוק של אותו יום לצורכי תשואה וגרף, ובעלות הממוצעת שהזנת לצורכי רווח לא ממומש. נתוני תשואה ודיבידנד נספרים מתאריך הפתיחה בלבד."
