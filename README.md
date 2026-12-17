# Iberia: 350 million years of Portugal and Spain

An illustrated, interactive timeline. It is a plain static site: no build step, no server, no accounts.

Open `index.html` in a browser to see it.

## Put it on GitHub Pages

1. Create a new **public** repository, for example `iberia-timeline`.
2. Upload everything in this folder, keeping the folder structure. `index.html` must sit at the top level.
3. In the repository, open **Settings > Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
4. After a minute or two the site is at `https://YOUR-USERNAME.github.io/iberia-timeline/`.

## Embed it in Google Sites

In Google Sites choose **Insert > Embed > By URL**, paste the GitHub Pages address and drag the frame as wide and tall as you can. Do not paste the HTML itself: the pictures are separate files and would not load.

## Link to one event

Add the event's id to the address, for example `.../iberia-timeline/#gama`.

## Change or add events

- `data/events.js` holds every event, in date order. `from` lists the ids of the events that led to it.
- `images/NN.jpg` and `images/thumb/NN.jpg` are numbered by position in that list, so adding an event in the middle means renumbering the pictures after it.
- `data/credits.js` holds each picture's caption, author and licence.

## Credits

Pictures come from Wikimedia Commons. Each one is credited in the site, under **About** and beside the picture. Several use Creative Commons licences that require that credit, so keep it.

Plate movements: Merdith and others (2021), through the GPlates Web Service. Modern map: Natural Earth. Map drawing: d3-geo.
