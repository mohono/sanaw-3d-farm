# SANAW Virtual Farm

Explore a 3D farm or take a guided tour in Persian or English. Follow sensor readings from the greenhouse and pumping station to the SANAW dashboard, then see how a rule or an operator controls a fan.

The tour uses simulated readings and recorded SANAW dashboards. You can run it without farm hardware, a SANAW account, or a backend.

## Run locally

Install [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org/) 22.12 or newer with npm. Then run these commands in a terminal to get the branch with the guided tour.

```sh
git clone --branch redesign/photoreal --single-branch https://github.com/mohono/sanaw-3d-farm.git
cd sanaw-3d-farm
npm ci
npm run dev
```

Keep the terminal open and choose a view in your browser.

- [Explore the farm](http://localhost:5180/)
- [Start the tour in English](http://localhost:5180/?tour=1&lang=en)
- [شروع تور فارسی](http://localhost:5180/?tour=1&lang=fa)
- [Open the lighter illustrated tour](http://localhost:5180/?tour=1&lang=en&lite=1)

If port `5180` is busy, use the port Vite prints in the terminal. Press `Ctrl+C` to stop the server.

## Preview a production build

```sh
npm run build
npm run preview
```

The build goes into `dist/`. Open [the local preview](http://localhost:5181/) to try it.

[Asset credits](CREDITS.md)
