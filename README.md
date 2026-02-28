# 🖍️ Blindraw

🚀 **Play Now:** [https://blindraw.vercel.app/](https://blindraw.vercel.app/)

**Blindraw** is a wildly fun, interactive web-based drawing game that challenges you to sketch under time pressure and watch as an AI tries to guess your doodles! Wrapped in a vibrant, comic-book style Neo-Brutalist design, it's designed to bring out your inner artist—even if you're drawing blind.

---

## ✨ Features

- **Classic Draw mode:** Given a random prompt (like an apple, a car, or a dog), you have limited time to draw it on the canvas before the AI model attempts to recognize your masterpiece.
- **✋ Air Draw mode:** Put down your mouse! Utilizing your device's camera and MediaPipe's Hand Landmarker tracking, you can trace your cursor and draw directly in thin air using just your index finger.
- **Smart Eraser Gestures:** Made a mistake in Air Draw? Simply raise two fingers (Index + Middle) to seamlessly switch your digital brush into an eraser.
- **Gallery & Leaderboard:** Earn points for fast, recognizable drawings. Compete on the leaderboard, complete progressive challenges, and save your best (or worst) creations to your personal local gallery!
- **Dynamic Comic Aesthetic:** Bold borders, bright colors, pop-in animations, and dotted backgrounds bring an incredibly satisfying, tactile feel to the interface.

---

## 🚀 How to Run Locally

Since Blindraw utilizes a live camera feed for its 'Air Draw' feature, modern browser security protocols require the web app to be served over a secure origin (like `localhost` or `https`). Opening the `index.html` file directly via double-clicking won't work for everything.

The easiest way to get it running is using `npx`:

1.  Make sure you have [Node.js](https://nodejs.org/) installed.
2.  Open your terminal, navigate to the `Blindraw` folder, and run:
    ```bash
    npx serve
    ```
3.  Open the local address provided in your terminal (usually `http://localhost:3000`) in your web browser.

---

## 🛠️ Technologies Used

- **Frontend:** HTML5 Canvas, Vanilla CSS (Flexbox/Grid, Neo-Brutalist UI styling), JavaScript (ES6+).
- **Computer Vision:** Google's **MediaPipe Hand Landmarker** for real-time 3D hand tracking algorithms inside "Air Draw".
- **AI Recognition:** Integrated local or web-based doodle recognition models (varies based on current API implementation).

---

## 👤 Author

Developed by **Dilshan Cheerangan**.
