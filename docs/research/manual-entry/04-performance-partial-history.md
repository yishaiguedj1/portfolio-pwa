# 04 — מדדים ותשואה כשחלק מהתיק בלי תאריכים (היסטוריה חלקית)

מסמך מחקר (רשת בלבד, ללא שינוי קוד). שאלת היסוד: איך מחשבים ומציגים שווי, רווח, TWR, XIRR, גרף, השוואה למדד, דיבידנדים ומס כשחלק מהאחזקות הוזנו "לפי מחיר ממוצע" בלי תאריך. כל הניסוחים הם תיאור התנהגות במילים שלנו.

## תקציר מנהלים

- **שווי ורווח לא ממומש** לא צריכים תאריכים: כמות × שער נוכחי, מול עלות ממוצעת. זה בטוח להציג תמיד.
- **TWR ו־XIRR** כן צריכים תאריכים של תזרימים. כשחסר תאריך, אין דרך "ישרה" לחשב אותם לאחזקה הזו. הפתרון המקובל: להגדיר תאריך פתיחה כתזרים חיצוני ולחשב מאותו תאריך בלבד.
- **גרף:** בלי טיפול בתזרים הגרף קופץ ביום ההוספה. הפתרון: להציג גרף תשואה (TWR/מנורמל) ולא גרף שווי, ולהתייחס להוספה כתזרים חיצוני.
- **השוואה למדד** ו**דיבידנדים** צריכות אותו תאריך פתיחה, ולכן יש לסמן אותן "מאז תאריך הפתיחה" ולא "מאז תמיד".
- **מס:** לא לחשב רווח ריאלי לפי ממוצע בלי תאריך ועלות אמיתיים; להציג אומדן עם הסתייגות.

## 1. TWR מול MWR/IRR/XIRR מול תשואה פשוטה

### מה כל מדד צריך כקלט

| מדד | קלט נדרש | מה קורה כשחסר תאריך |
|---|---|---|
| תשואה פשוטה (Simple return) | שווי התחלה, שווי סוף. מתאימה רק כשאין תנועות בתקופה. | אין תלות בתאריכי אחזקה בודדת, אבל "שווי התחלה" של אחזקה שנכנסה באמצע לא מוגדר. |
| TWR | שווי בכל נקודת תזרים ובסוף כל תקופת משנה, ותזרימים בסכום ובתאריך; תקופות המשנה מחוברות גיאומטרית. | אי אפשר לפצל תקופות בלי תאריך כניסה. |
| MWR / IRR / XIRR | שווי התחלתי, כל תזרים עם סכום ותאריך, ושווי סיום. נפתר איטרטיבית. | בלי תאריך לא ניתן להגדיר את סדרת התזרימים; XIRR ב־Excel מחייב תאריך לכל ערך וגם לפחות תזרים שלילי אחד וחיובי אחד. |

מקורות: [Portfolio Performance — Performance](https://help.portfolio-performance.info/en/concepts/performance) (הגדרות תשואה פשוטה, MWR ו־TWR), [Kitces — TWR/DWR/IRR](https://www.kitces.com/blog/twr-dwr-irr-calculations-performance-reporting-software-methodology-gips-compliance/) (טבלת קלטים לשלוש השיטות), [PP — money-weighted](https://help.portfolio-performance.info/en/concepts/performance/money-weighted) (קלטים: MVB, תזרימים, ימים שנותרו, MVE), [Microsoft — XIRR](https://support.microsoft.com/en-us/office/xirr-function-de1242ec-6477-445b-b11b-a303ad9adc9d) (כל ערך מצורף לתאריך; תאריך שקודם לתאריך ההתחלה מחזיר שגיאה), [Google Sheets — XIRR](https://support.google.com/docs/answer/3093266) (חובה תזרים שלילי וחיובי).

### מי משתמש במה
- **GIPS** (תקן דיווח מקצועי) דורש TWR כי הוא מנטרל תזרימים חיצוניים; לתקופות מ־2010 נדרשת הערכה בתאריך כל תזרים גדול. מקור: [Kitces](https://www.kitces.com/blog/twr-dwr-irr-calculations-performance-reporting-software-methodology-gips-compliance/) (מקורות משניים; לא נמצא טקסט ה־GIPS עצמו).
- **TWR** מדד לביצועי האסטרטגיה, **IRR** מדד לתשואת המשקיע בפועל, כולל תזמון ההפקדות. בדוגמה ב־Kitces אותה השקעה נתנה TWR של +40% מול IRR של −10.22% בגלל הפקדה גדולה לפני ירידה. מקור: [Kitces](https://www.kitces.com/blog/twr-dwr-irr-calculations-performance-reporting-software-methodology-gips-compliance/).
- **Sharesight** משתמש בגרסה של Modified Dietz (משוקללת־כסף), לא ב־IRR, כי IRR עלול לתת תוצאות לא סבירות או להיכשל כשהתזרימים תנודתיים. מקור: [Sharesight — שיטת חישוב](https://help.sharesight.com/performance_calculation_method/).
- **Portfolio Performance** מחשב TWR יומי: תזרים נכנס נחשב בתחילת היום, יוצא בסוף, והנוסחה היומית היא (MVE + CFout) / (MVB + CFin). מקור: [PP — time-weighted](https://help.portfolio-performance.info/en/concepts/performance/time-weighted).
- **Modified Dietz** היא חלופה שמקרבת TWR בלי שווי בכל תזרים: משקלל כל תזרים לפי חלק התקופה שהוא היה בתיק. נוסחה מקובלת (מהידע הכללי, מאומתת חלקית במקורות): (EMV − BMV − ΣCF) / (BMV + ΣWᵢ·CFᵢ). חולשה: דיוק נפגע כשיש תזרים גדול או תנודתיות גבוהה. מקורות: [Wikipedia — Modified Dietz](https://en.wikipedia.org/wiki/Modified_Dietz_method), [CFI](https://corporatefinanceinstitute.com/resources/capital_markets/modified-dietz-method-mdm/).

### מה קורה כשחסר תאריך לחלק מהאחזקות
- אין מקור שמתאר מוצר שמחשב TWR/XIRR לאחזקה בלי תאריך בכלל. **לא נמצא מקור.** כל המוצרים שנמצאו מחייבים תאריך או מגדירים תאריך סינתטי (ראו קובץ 03).
- Snowball: בתיק "אחזקות בלבד" (בלי תאריכים) יש רווח לא ממומש, תחזית דיבידנד והשוואה למדד, אך IRR ורווח ממומש רק בתיק עסקאות. מקור: [Snowball — Holdings vs Transactions](https://help.snowball-analytics.com/holdings-vs-transactions/).
- Quicken: ערכי Placeholder (בלי תאריך ובלי מחיר) לא שמישים בדוחות ביצועים ובכלי מס. מקור: [Quicken](https://info.quicken.com/win/about-placeholder-entries).

## 2. איך מוצרים מציגים תשואה "חלקית"

- **תקופת דוח שלא כוללת רכישה:** ב־Sharesight, אם טווח התאריכים לא כולל את תאריך הקנייה, העלות המקורית לא נלקחת בחשבון והתשואה נמדדת משערי שוק בתחילת הטווח ובסופו. כדי לכלול מחיר רכישה בוחרים "מאז הרכישה הראשונה". מקור: [Sharesight — שיטת חישוב](https://help.sharesight.com/performance_calculation_method/).
- **תקופות קצרות משנה:** Sharesight מציג תשואת תקופת אחזקה (לא שנתית) כשהתקופה הממוצעת קצרה משנה, ושנתית מעבר לכך. מקור: אותו עמוד. זו הגנה מפני "פרסום" אחוז שנתי מנופח על נתונים של שבועות.
- **Stockevents:** מצב ביצועים מבוסס TWR שמתחיל ב־0% בתחילת הטווח שנבחר, ומנטרל הפקדות, משיכות, וקניות/מכירות שלא מקושרות למזומן במעקב. מקור: [Stockevents](https://stockevents.app/en/help/understand-holdings-display-options-and-performance-calculation).
- **Simply Wall St:** בתיק אחזקות בלבד מוצגת תשואה כוללת על בסיס מחיר ממוצע מהברוקר, בלי ניתוח ביצועים מפורט. מקור: [Simply Wall St](https://support.simplywall.st/hc/en-us/articles/14043205549071-Which-Portfolio-Method-is-Best-for-You) (לפי תוצאת חיפוש).
- **כוכבית/אזהרה:** לא נמצא מוצר שמתעד כוכבית מפורשת ל"נתונים חלקיים". הדפוס הקרוב ביותר הוא החלפת שם התקופה ("מאז הרכישה", "מאז התחלנו לעקוב") וסוג עסקה ייעודי. **לא נמצא מקור** לסימון ויזואלי ספציפי.

**לנו:** להציג תווית ברורה "מאז [תאריך פתיחה]" ליד כל מדד תשואה כשיש אחזקות לפי ממוצע, ולהימנע מ־% שנתי כשהתקופה קצרה משנה.

## 3. "קפיצות" בגרף והפתרון

### הבעיה
- גרף שווי (Market Value) קופץ ישירות כשמוסיפים אחזקה, כי נכנס כסף חדש, לא רווח. מקור: [StockAnalysis — Portfolio performance chart](https://stockanalysis.com/help/accounts-and-billing/portfolio-performance-chart/) (לפי תוצאת חיפוש; לא נקרא ישירות).
- גם גרף שמשווה שווי כולל לעלות מצטברת אינו ניטרלי לתזרימים: הוספת פוזיציה משנה את התשואה. מקור: [Stockopedia](https://www.stockopedia.com/product-updates/released-an-accurate-view-of-your-portfolios-time-weighted-return-over-time-818254) (לפי תוצאת חיפוש).
- משתמשים דיווחו על קפיצות TWR אחרי הפקדות בכלים אחרים, לרוב כשההפקדה הוזנה לא נכון ולא כתזרים. מקור: [Simplifi community](https://community.simplifimoney.com/discussion/comment/41257) (לפי תוצאת חיפוש).

### שיטות מניעה שנמצאו
1. **תזרים חיצוני ביום הפתיחה:** עסקת "העברה פנימה" נחשבת תזרים נכנס; TWR מחבר תקופות גיאומטריות כך שהכסף שנכנס לא נספר כרווח. מקורות: [PP — system overview](https://help.portfolio-performance.info/en/concepts/system-overview), [PP — time-weighted](https://help.portfolio-performance.info/en/concepts/performance/time-weighted).
2. **נורמליזציה ל־0% בתחילת הטווח:** גרף תשואה מתחיל באפס ומשתנה רק מתשואת שוק (Stockevents — מקור למעלה).
3. **שווי שוק ביום הפתיחה כבסיס:** Sharesight משתמש בשער שוק ביום יתרת פתיחה, לא בעלות, כדי לא להטות את התשואה. מקור: [Opening balance](https://help.sharesight.com/opening-balance/).
4. **הערכה לפני כל תזרים:** הדיוק המרבי ב־TWR דורש שווי ממש לפני כל תזרים; עם ערכים חודשיים בלבד מקבלים קירוב. מקור: [PP — time-weighted](https://help.portfolio-performance.info/en/concepts/performance/time-weighted).

### הקשר לבעיה אצלנו
הבעיה שתוארה: הגרף נבנה מעסקאות בלבד, ואחזקות לפי ממוצע נעלמות; בתיק שכולו ממוצע הגרף מניח שהכמות של היום הוחזקה תמיד. ממצאי המחקר:
- הנחה של "כמות של היום הוחזקה תמיד" מייצרת היסטוריה בדויה (שווי עבר שלא היה קיים). אף מקור לא ממליץ על כך; הגישה המקובלת היא להתחיל מתאריך הפתיחה.
- לכן: בגרף שווי, אחזקה לפי ממוצע תתחיל בתאריך הפתיחה עם קפיצה מסומנת (נקודה/סימון), ובגרף תשואה היא תיכנס כתזרים נכנס כך שאין קפיצה.

## 4. השוואה למדד כשחלק בלי היסטוריה

- **Sharesight:** ההשוואה למדד מניחה שאותו הון הושקע לאורך כל התקופה, ולכן שינויי הון מרובים לא משתקפים במלואם; היא משתמשת במחיר הפתיחה של היום, כך שתוצאות מתרחקות אם מחיר הקנייה בפועל שונה. מקור: [Sharesight — שיטת חישוב](https://help.sharesight.com/performance_calculation_method/).
- **Snowball:** בתיק אחזקות בלבד יש השוואה למדד כמו S&P 500, בתיק עסקאות ההשוואה מבוססת על העסקאות בפועל. מקור: [Snowball](https://help.snowball-analytics.com/holdings-vs-transactions/).
- **גישה מקובלת (מהמקורות שנמצאו):** להשוות רק את החלק שיש לו תאריך, ולבנות מדד "כאילו" שהכסף שנכנס בכל תזרים הושקע במדד באותו יום (שכפול תזרימים). זה הכללה שלנו מהעיקרון של Sharesight; לא נמצא מוצר שמתעד זאת במפורש. **לא נמצא מקור** לתיאור מלא.
- **המלצה:** השוואה למדד תתחיל מתאריך הפתיחה של האחזקות הלא־מתוארכות, עם כיתוב "מאז [תאריך]". כשאין תאריך לכל התיק: להסתיר את ההשוואה או להציג רק עבור החלק המתוארך.

## 5. דיבידנדים לאחזקה לפי ממוצע

- ב־Sharesight יתרת פתיחה מסירה נתוני דיבידנד היסטוריים, כי ההיסטוריה המלאה לא ידועה; דיבידנדים נוצרים אוטומטית מכאן והלאה כ"עסקאות לא מאושרות". מקורות: [Sharesight — my portfolio doesn't match](https://help.sharesight.com/my-portfolio-doesnt-match-my-broker-what-to-do/) (נאמר בתוצאת חיפוש), [Bulk import](https://help.sharesight.com/upload-import-opening-balances), [Automatically generated dividends](https://help.sharesight.com/automatically-generated-dividends-and-adjustments/).
- ב־Stockevents ההמלצה היא לבחור תאריך שלפני תאריכי אקס־דיבידנד שרוצים לספור, כלומר הדיבידנד נספר מהתאריך שנבחר לפי הכמות שהוזנה. מקור: [Stockevents](https://stockevents.app/en/help/understand-holdings-display-options-and-performance-calculation) (המשפט לא אומת בדף עצמו; **לא נמצא מקור** מאומת).
- Snowball בתיק אחזקות מציג דיבידנד עתידי, תשואה ותשואה על עלות, לא דיבידנדים שהתקבלו. מקור: [Snowball](https://help.snowball-analytics.com/holdings-vs-transactions/).
- **הסיכון** (מסקנה שלנו, לא מקור): חישוב דיבידנד "מאז תאריך הפתיחה לפי הכמות הנוכחית" הוא הנחה שהכמות לא השתנתה, ושיכולה להיות רחוקה מהאמת. אם המשתמש בחר תאריך רחוק אחורה, התיק יציג דיבידנדים שמעולם לא התקבלו. לכן עדיף לספור רק מתאריך ההזנה/הפתיחה קדימה, ולסמן "מחושב לפי כמות נוכחית".
- מס: ניכוי במקור על דיבידנד זר ותקבולי ברוקר לא יתקבלו מאחזקה לפי ממוצע; לא נמצא מקור על פירוט אופן הצגה.

## 6. המלצה לפי מדד

| מדד | המלצה כשחלק מהתיק לפי ממוצע | מקור/נימוק |
|---|---|---|
| שווי נוכחי | לכלול תמיד (כמות × שער). | לא תלוי בתאריך; Snowball מציג זאת גם בתיק אחזקות בלבד ([Snowball](https://help.snowball-analytics.com/holdings-vs-transactions/)). |
| רווח לא ממומש | לכלול, לפי העלות הממוצעת שהוזנה. | אותו מקור; ב־Sharesight העלות המקורית נשמרת לדוחות רווח הון ([Opening balance](https://help.sharesight.com/opening-balance/)). |
| TWR | לחשב רק מתאריך הפתיחה; יתרת הפתיחה נחשבת תזרים נכנס בשער שוק. כיתוב "מאז [תאריך]". | [PP — time-weighted](https://help.portfolio-performance.info/en/concepts/performance/time-weighted), [Sharesight](https://help.sharesight.com/opening-balance/). |
| XIRR | לכלול רק מתאריך הפתיחה; לא להציג כשפחות מכמה שבועות. הזהרה מתשואה שנתית נפוחה. | [Sharesight — שיטת חישוב](https://help.sharesight.com/performance_calculation_method/), [Microsoft XIRR](https://support.microsoft.com/en-us/office/xirr-function-de1242ec-6477-445b-b11b-a303ad9adc9d). |
| גרף | גרף תשואה (לא שווי) לאחזקות לפי ממוצע; האחזקה נכנסת בתאריך הפתיחה כתזרים; לא להניח כמות היסטורית. | [Stockevents](https://stockevents.app/en/help/understand-holdings-display-options-and-performance-calculation), מסקנה שלנו. |
| מדד השוואה | מתאריך הפתיחה, עם כיתוב; או רק לחלק המתוארך. | [Sharesight](https://help.sharesight.com/performance_calculation_method/). |
| דיבידנד | רק מתאריך הפתיחה קדימה, עם סימון "לפי כמות נוכחית". | [Sharesight — הסרת היסטוריה](https://help.sharesight.com/my-portfolio-doesnt-match-my-broker-what-to-do/), מסקנה שלנו. |
| מס | אומדן בלבד: 25% על רווח ריאלי, עלות ותאריך נדרשים; FIFO. לא להציג כדוח. | [IBI](https://www.ibi.co.il/trade/stock-market-taxation/), [PwC](https://taxsummaries.pwc.com/israel/individual/income-determination). |

## פערים שלא נסגרו

- Ghostfolio, Wealthfolio, Parqet, Getquin, Kubera ו־Banktivity: **לא נמצא מקור** על טיפול באחזקה ללא תאריך.
- סימון ויזואלי ל"נתונים חלקיים" (כוכבית וכד'): **לא נמצא מקור**.
- חישוב מס כשחסרה עלות מקורית בנייר זר: **לא נמצא מקור** רשמי; לאימות מול יועץ מס.
