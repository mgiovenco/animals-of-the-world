# Animals of the World

Owen’s Safari is a peaceful, free-roaming browser game. Open index.html in a modern browser with all the PNG and JS files alongside it. No build step or server is needed. For GitHub Pages, serve the root of main.

- Move with WASD, arrow keys, the on-screen stick, or a tap on the ground. Hold Shift for extra speed.
- Choose Walk (1), Jeep (2), or Boat (3). Boats launch automatically at the coast. Choosing Boat inland takes you to water. Choosing Walk or Jeep at sea takes you to shore.
- Tap an animal for its name. L toggles labels. Animals (F) lets you search for an animal and visit it.
- World map (M) offers 55 destinations on seven continents and at sea. Choose a dot or use the list. Escape closes the guide.
- Use + and − on the screen to zoom. The music note toggles synthesized nature sounds.

The map and wildlife ranges are imaginative approximations. The 216 animal entries include broad animal groups and domestic varieties. This is a play world, not a scientific atlas.

## How it works

index.html holds the controls and canvas. animals.js defines sprite rectangles, animal names, continent outlines and habitat lists. game.js handles input, travel, procedural scenery, animation and rendering. The 193,000 × 139,000 world is drawn around the explorer with a bounded cache of ground tiles. A seeded grid keeps scenery and animal territories consistent when you return. There is no backend, account, tracking, combat or saved progress.
