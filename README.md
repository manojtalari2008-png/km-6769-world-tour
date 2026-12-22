https://km-6769-world-tour.vercel.app/


# KM 6769 · World Tour

A single-player arcade racer with 90 stages across three tours, 36 cars and a rotating 3D garage. Take a night drive through Paris, try a time trial in any city or count clean overtakes in Rush.

![KM 6769 on the road to the Eiffel Tower](assets/paris.webp)

## Play

**Computer**  Download the repository with **Code → Download ZIP**. Extract the entire folder, open **index.html** in a current browser and press **Enter** twice. The first press selects guest mode. The second starts the race. You can also click **Play as guest → Start race**.

**Phone or tablet**  Open the published GitHub Pages link in your browser. Turn your device sideways. Choose **Play as guest → Start race**. Use the on-screen controls or change the steering style in Settings.

The car accelerates automatically. Cross both green gates to add time. Each career stage has its own goal. Time trial and Rush let you pick any of the 90 locations.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | A / D or ← / → | Direction buttons, wheel or stick |
| Brake | S or ↓ | Brake |
| Nitro | Space or ↑ | Nitro |
| Pause or resume | P | Pause, then Resume |
| Sound | M | Speaker button |

Guest runs are temporary. To keep progress, choose **Driver name & PIN**, create a local profile and keep the backup code private. Use a new game PIN. The email option is a local identifier. This edition has no online accounts, email verification or server sync.

Saves depend on the browser and site address. Local files and the published site can have separate saves. Clearing browser data can remove them. In-game currency has no cash value.

## Publish your copy on GitHub Pages

1. Create a repository. On GitHub Free, use a public repository for Pages.
2. Extract the project. In GitHub, select **Add file → Upload files** or use the upload link in an empty repository. Drag the **contents** of the project folder into the upload area and commit to the main branch.
3. Check that **index.html**, **KM6769.js**, **README.md**, **assets**, **licenses** and **tests** appear at the top level. Keep the original capitalization.
4. Open **Settings → Pages**. Choose **Deploy from a branch**, select **main** and **/ (root)**, then **Save**. If your default branch has another name, select it instead.
5. After deployment, use **Visit site** and share that address. You can also add it to the repository's About section. The in-game Share button on a hosted copy offers a direct guest link.

The repository file view shows the code. The Pages address runs the game. See [GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Edit and test

Open **KM6769.js** in your editor. Change **rushSeconds** in **TUNING** from 60 to 90, save, then refresh **index.html** and select Rush. The settings, physics, controls, drawing and menus live in the same source file.

The assets folder contains the original artwork, fonts and models. The game loads city and car packs as needed. The full extracted folder works offline on desktop. No build step, package manager or server is required to play.

If you have Node.js 20 or newer, the optional command below simulates the campaign and checks the artwork, cars and rewards.

~~~sh
node tests/check.mjs
~~~

## If the game will not open

- Extract all files before launching. Keep the assets folder beside index.html and KM6769.js.
- On Windows, right-click index.html and choose **Open with → Chrome** or **Microsoft Edge**.
- On a phone, open the published link in a full browser. ZIP and messenger previews can block scripts.
- If a Pages link shows a README or a 404, check that the selected folder contains index.html. GitHub may take a few minutes to publish changes.
- If the game feels slow, choose **Smooth** in Settings. On browsers without the required 3D support, the garage can show a still preview.

The vehicles are unofficial interpretations. The brand names belong to their respective owners. Font licenses for Barlow and Inter are in the licenses folder.
