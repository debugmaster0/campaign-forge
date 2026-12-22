# Campaign Forge

A desktop app for building branching D&D campaigns with a local Ollama model.

## Run it

Ollama must be running with at least one model (`ollama pull gemma4:12b`).

    npm install
    npm run build
    npm start

`npm run dev` reloads as you edit.

## Mac app

`npm run dist:app` builds `dist/mac-arm64/Campaign Forge.app`. Double-click it, or drag it into Applications. Ollama still needs to be running. Rebuild after changing the code.

## Use it

1. **New campaign**: type your idea and drop in notes (text, Markdown, Word, PDF, images). Try `samples/drowned-crown.md`.
2. The guide proposes cards, paths and lore. They show dashed on the map until you **Add to campaign** or **Discard**.
3. Click a card to edit it, **Branch from here** or **Flesh out**. Drag between the dots to connect cards yourself.
4. The **Lore** tab holds people, places, factions and items. Change an entry's **Type** if the model got it wrong, and use **Part of** to nest a sub-faction or a place inside another.
5. Each step has a checklist at the top of the Guide tab. When it is complete, the button turns gold: **Next step** moves through Foundation, World, Cast, Story spine, Branches, Encounters and Session prep.
6. **Export** saves the campaign as a Markdown document. Add that file to a **New campaign** to restore it exactly: cards, paths, lore, notes and layout. Chat history, uploads and suggestions you have not added are not included.

**Tidy layout** re-arranges cards you have moved and zooms out to show the whole story.

Campaigns are saved on this computer, in the app's data folder. Nothing is sent anywhere except to Ollama on your machine.

## Checks

    npm test                 # core logic
    npm run typecheck
    node test/e2e.mjs        # drives the real app and model; run after a build

## Installers

`npm run dist` builds a `.dmg` on a Mac or an installer on Windows. They are unsigned.

## Limits

- Only the first 24,000 characters of uploaded text are sent to the model.
- Scanned PDFs have no text; upload the pages as images.
- Encounters are suggestions, not balanced 5e stat blocks.

## License

[MIT](LICENSE)
