# HSK flashcards

Flashcards for the **HSK Standard Course** (标准教程) books: HSK 3 (lessons 1–20) and HSK 4 上/下 (lessons 1–20), about 1,000 words.

- **Study a lesson**: pick HSK 3 or HSK 4, then a lesson. Its words come up shuffled.
- **Practice**: shuffles every word from HSK 3 Lesson 1 up to the furthest lesson you've opened in Study (you can change "Up to").
- **Card**: hanzi first. Tap to see pinyin, a pronunciation button, the Vietnamese and English meaning, and an example sentence with pinyin and Vietnamese.
- **Grade each card**: Forgot / Need to remind / Easy. The home screen keeps a *Forgot* pile and a *Need to remind* pile so you can go straight back to them. A forgotten card also comes back four cards later in the same session.
- Progress is saved in this browser on this device (localStorage). No account, no server.

Keyboard: Space flips, 1 / 2 / 3 grade, Esc goes home.

## Run

```bash
npm install
npm run dev
```

## Word data

`data/words.json`: one entry per word: `level`, `lesson`, `h` hanzi, `p` pinyin, `en`, `vi`, `ex` example, `exp` example pinyin, `exvi` example in Vietnamese.

Lesson lists come from [joelypoley/hsk_standard_course_vocab](https://github.com/joelypoley/hsk_standard_course_vocab) (the word tables at the back of the books, OCR'd and hand-corrected). Vietnamese meanings, English glosses and example sentences were generated with Claude and may contain mistakes: fix any you spot directly in `data/words.json`.
