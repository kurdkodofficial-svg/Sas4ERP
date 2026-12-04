# بڵاوکردنەوەی SAS4ERP لەسەر Roar AI (ڕێبەری ٣ هەنگاوی)

ئەم پڕۆژەیە بە تەواوی بۆ بڵاوکردنەوە لەسەر **Roar AI** ئامادەکراوە (`Dockerfile`، سێرڤەری Express + React و دروستکردنی خۆکاری هەموو ٨ خشتەی PostgreSQL).

## هەنگاوی ١: گواستنەوەی کۆد بۆ Roar AI
یەکێک لەم دوو ڕێگایە هەڵبژێرە:
1. **لە ڕێگەی GitHub (باشترین و خێراترین):** کۆدەکە لە ڕیپۆی GitHubـەکەت نوێ بکەرەوە، پاشان لە داشبۆردی **Roar AI** کرتە لە **Deploy from GitHub** بکە و ڕیپۆکە هەڵبژێرە.
2. **لە ڕێگەی فایلی ZIP:** لە ناو SAS4ERP کرتە لە `Tools -> بڵاوکردنەوە لەسەر Roar AI -> داگرتنی پاکێجی Roar AI (ZIP)` بکە و ڕاستەوخۆ بەرزی بکەرەوە.

## هەنگاوی ٢: ڕێکخستنی Build & Start (ئەگەر بەبێ Docker بڵاوی بکەیتەوە)
- **Build Command:** `npm run build`
- **Start Command:** `npm start`
- **Port:** `3000`
- **Health Check Path:** `/api/health`
*(ئەگەر Roar AI بە شێوەی خۆکار `Dockerfile`ـەکە ببینێت، هەموو ئەم هەنگاوانە بە خۆکاری جێبەجێ دەبن).*

## هەنگاوی ٣: زیادکردنی Environment Variables لە Roar AI
لە بەشی **Environment Variables** لە Roar AI ئەم کلیلانە دابنێ:
- `NODE_ENV` = `production`
- `DATABASE_URL` = بەستەری PostgreSQLـی تایبەت بە Roar AI *(هەموو ٨ خشتەی هۆڵدینگە سەربەخۆکان بە خۆکاری لە یەکەم کارپێکردندا دروست دەبن)*
- `GEMINI_API_KEY` = کلیلی API بۆ خزمەتگوزارییە زیرەکەکان (ئارەزوومەندانە)
- `APP_URL` = ناونیشانی سایتی بڵاوکراوەت لە Roar AI
