# Pharmacology test platform

A static site (GitHub Pages) for timed, book-only tests with spoken answers, graded by hand-checked listening, with results shown on the page. Reusable for other topics.

## Structure
- `index.html`: home picker (cards for each test, "attempt in progress" pill from localStorage).
- `a.html`, `b.html`: one entry page per test. Each loads its own data and app files.
- `style.css`, `b.css`: shared look and the iOS-style look (system fonts, rounded cards, bottom sheet).
- Test A: `mcq.js`, `shortq.js`, `longq.js`, `bookmap.js`, `expl.js`, `app.js`, `results.js`. Storage key `pt2_state_v1`.
- Test B: `bmcq.js` (72 MCQs), `bshort.js` (28 spoken, 10 marks each with a rubric), `bbookmap.js`, `bexpl.js`, `bimg*.js` (small figure images as base64), `bapp.js`, `bresults.js`. Storage key `ptB_state_v1`, attempt ids start `TB-`. Book crops live at the repo root as `bc-<cropname>.jpg` (Test B) and `bc-a-<cropname>.jpg` (Test A) and are served as static files.
- Do not change question ids, storage keys or the saved-state format while someone is mid-attempt.

## Add a test or subject
1. Copy `b.html` to `<name>.html`, copy `bapp.js`/`bresults.js` and change the storage key, the attempt id prefix, title and page range text.
2. Write the data files: MCQ rows, spoken question rows, book map (id -> pages, crop names), explanations (id -> full model answer from the book only).
3. Cut book crops and put them in this repo as `bc-<cropname>.jpg` (Test B) or `bc-a-<cropname>.jpg` (Test A). The results page loads them straight from the repo as static files, lazy-loaded, with the next images preloaded and tap or pinch to zoom. Figures shown during the test go in `bimg*.js` as base64 (keep each file under about 40 KB).
4. Add a card to `index.html`.
5. Check: render at 390 px wide, run a seeded attempt, run the recorder path, compare file md5s against the live site.

## Question format
- MCQ row: `[id, topic, level, [pages], question, options[4] (correct option first, the page shuffles), reason, stimulusImage]`.
- Spoken item: `{id, topic, lv, pages, pts, need, q, keys:[{l: label, a: [accepted words]}], model answer, crops}` (see `bshort.js`).
- Each question carries source page(s), a level (easy, medium, hard) and book crops, or "not found in the book".

## Submissions and grading
- The page posts each answer, recording (webm) and final state to a Google Apps Script web app. It writes them to one Drive folder per attempt under the submissions folder. The script URL and folder ids are kept out of this public repo's docs; the URL is in the page code because the browser needs it.
- Grading is done by listening to the recordings (converted with ffmpeg) and checking MCQs against the key. Never use browser speech recognition.
- Results go in `grading.json` in the attempt folder: `{v:1, status:"partial"|"graded", summary_note, q:{<id>:{score,max,verdict,answer,flags[],hits[],missed[],note,tempting}}}`. The page polls it and shows a summary, a question navigator, per-question cards (her answer, key, explanation, book crops, personal feedback).
- Pass bars: MCQ 75%. Spoken average 70% with no question under 40%. Items only mentioned in passing in the book are bonus and reported both ways. Unclear spoken words are flagged, not marked down. A wrong key is marked so she is not penalised.

## Quality rules
- Questions come only from what the book explains. No outside knowledge, nothing only mentioned, no inference.
- Clear, specific questions with few parts. MCQs with plausible distractors. Use the book's own figures.
- Every answer is fully explained (the why), with page cites.
- Attempt code is the access secret. Never commit codes, answer keys of live attempts, or her results.

## Known limits
- Anyone with the receiver URL can post to it.
- Crop boxes were set by eye.
- Phones may need a hard reload after a deploy (Pages build takes about a minute).

## Question counts and dropped ids

- Test A: 94 questions, 71 MCQ (a1-a38, r1-r33) plus 23 spoken (s1, s3-s12, l1-l12).
- Test B: 100 questions, 72 MCQ plus 28 spoken, after Krishna cut it to 100 on 10 Dec 2026. The full bank of 126 MCQ plus 29 spoken is still in git history and the crop files are untouched; the 54 dropped MCQs and spoken q27 are simply out of the live bank, so a reversal is one commit. Ids were not renumbered, so gaps in the m-sequence are expected.
- Ids that do not appear were dropped during the rewrite of Test B: m3, m6, m8, m9, m11, m12, m14, m16, m20-m22, m24, m25, m27-m29, m31, m33-m35, m40, m41, m47, m50, m52, m53, m55-m57, m59. Each one was either a duplicate of a kept question or asked something the book (pp.206-220, 278-290) does not state. Nothing that the book explains was removed. Test A has no s2 and Test B has no q3 for the same reason.
