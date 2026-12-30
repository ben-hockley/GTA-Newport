# GTA Port City

<img width="1536" height="1024" alt="image" src="https://github.com/user-attachments/assets/0540e768-ad65-49ea-8909-69572df93f6b" />

A GTA-style free-roam game set in Port City, a made-up version of Newport in Wales. It is for one player and runs in Chrome or Edge on a desktop or laptop, with nothing to install but Node.js and Git.

The whole map is built, and the game can be played from the title screen to six stars. Explore on foot or in anything with wheels, make money, spend it, and get away from the police. There are no story missions. [Run the latest version](#run-the-latest-version) explains how to start it.

## What is in the game

- **On foot:** walk, sprint, climb, vault, swim and take cover. Fight with fists, a rounders bat or a kitchen knife, shoot four kinds of gun and throw petrol bombs.
- **Vehicles:** 19 to drive, from a supermini, a motorbike and a golf buggy to a double-decker and an articulated lorry. Take a parked one or pull a driver out of the traffic. They dent, smoke, burn and explode.
- **Police:** witnesses report crimes, and up to six stars bring patrol cars, armed officers, road blocks, a helicopter and closed bridges.
- **Activities:** fifteen stunt jumps in slow motion, thirty hidden red dragons, four street races, three time trials, and work as a taxi driver or a vigilante.
- **Money:** weapon shops, clothes shops, resprays, a lock-up garage for four cars and three safehouses.
- **A living city:** people walk, shop, chat and run from danger, and have plenty to say, some of it in Welsh. Traffic has its rush hours, and trains that you can ride run on the main line.
- **Day, night and weather:** a day takes 48 minutes, rain comes and goes, and the River Usk rises and falls 6 metres with the tide.
- **Everything around it:** a minimap, a pause screen with the whole map, saved games, settings and gamepad support.

## The city

| Part | What stands there |
| --- | --- |
| City centre | High Street, Commercial Street, Buyers Walk with its steps and glass roof, and John Frost Square with its Transporter Bridge clock. Port City Market and Port City Arcade to walk through, a car park, a way over the roofs, the Wastegate Hotel, Ye Olde Money Launderer and Alacrity House. Port City Castle, Port City Bridge, the Steel Wave and the underpasses of the Old Roundabout are at its edge |
| Station | Four platforms, two round halls joined by a bridge, the orange footbridge to Devon Place and a taxi rank |
| Riverfront | The Riverside Theatre, the university and the footbridge with its leaning masts. Over the river are Clarence Place and Rowdy Parade, where you can walk on to the pitch and up into the stands |
| Stow Drive | Port City Cathedral, the Civic Centre and its clock tower, Port City Hospital, and Port City Park with its pavilion, bandstand and water garden |
| Mayday | George Street Bridge, the shops of Chepstow Road, terraces up to the turquoise baths and St John's church, and the Lysaght Institute |
| Pill and the docks | Commercial Road, Port City Docks, which guards keep private, and the Transporter Bridge with a gondola that carries you and your car |
| The west | Treadagain House with its park, lake and walled gardens, the winding terraces of Duffryn, a business park, the Gaer and Ridgeway |
| Spitty and the steelworks | The Port City Velodrome, whose banked track you can lap in a car, a stadium, a retail park, and the Llanburn steelworks with a strip mill to drive through and a conveyor to jump from. South of them lie the levels |
| The north-east | Caerlegion with its Roman amphitheatre, barracks, museum and High Street, and Gaelic Manor on its hill with a hotel and a golf course |
| Ring road | The M4, the Gridlock Tunnels, the A48 and City Bridge. A lap takes about five minutes |

## Where the project stands

The planned work is finished, apart from the [open issues](https://github.com/ben-hockley/GTA-Port-City/issues). These are the gaps to know about:

- **Speed:** on the reference laptop (Intel Core Ultra 7 256V, Arc 140V) busy streets averaged 39 to 53 fps on 27 December 2026, in Windows' "Best performance" mode. The city centre still froze for 0.1 to 0.2 seconds now and then as it loaded, and a chain of exploding cars drops below 25 fps ([#149](https://github.com/ben-hockley/GTA-Port-City/issues/149)).
- **Police and emergency services:** the helicopter is silent and plain from close up ([#154](https://github.com/ben-hockley/GTA-Port-City/issues/154), [#158](https://github.com/ben-hockley/GTA-Port-City/issues/158)), drivers do not make way for a siren ([#155](https://github.com/ben-hockley/GTA-Port-City/issues/155)), and no ambulance comes for the hurt ([#136](https://github.com/ben-hockley/GTA-Port-City/issues/136)).
- **Looks:** crumpled cars can look stretched instead of folded ([#150](https://github.com/ben-hockley/GTA-Port-City/issues/150)).
- **Left out:** the car radio, a last round of performance tuning, long automated play tests, a last pass over the night lighting and one over the graphics. Their issues were closed as not planned.

Multiplayer, phones, aircraft, boats to drive and shops to walk into are not planned for version 1.0.

## Run the latest version

These steps are for Windows. They also work on macOS and Linux.

### What you need

- **Node.js 24 LTS**, from [nodejs.org](https://nodejs.org/en/download). Node 22.18 or newer 22.x, and 26 or newer, also work.
- **Git**, from [git-scm.com](https://git-scm.com/downloads).
- **Google Chrome or Microsoft Edge**, up to date, on a desktop or laptop. Other browsers are not supported.

Accept the default options in both installers, then open a new **Command Prompt** (press Start, type `cmd`, press Enter).

### First time

Run these one at a time:

```bash
git clone https://github.com/ben-hockley/GTA-Port-City.git
```

```bash
cd GTA-Port-City
```

```bash
npm ci
```

```bash
npm start
```

The first time, this builds the game, which takes up to a minute. Then your browser opens at <http://localhost:5173>. If it is not Chrome or Edge, or none opens, open that address in one of them yourself. From then on `npm start` is enough. It builds again only after a change, and the game needs no internet connection.

Pictures from around the city take turns while the game loads, and a bar at the bottom right shows how far it has got. Then the title screen comes up, in front of Rowdy Parade, Port City Market, the Transporter Bridge, Buyers Walk, Port City station and the pavilion in Port City Park in turn, in changing weather. It is silent. Use the mouse, the arrow keys and Enter, or a gamepad:

- **Continue** goes on from your latest save. **Load game** lists all of them. Both appear once you have a saved game.
- **New game** starts at the beginning. If there is an autosave, press it twice, because the new game soon replaces it.
- **Settings** has the same list as the pause screen. Esc or B goes back.

In a new game you see your character from behind, on the pavement at the Old Roundabout, on a morning with broken cloud. Shops and offices stand along the streets to the south-west, the castle, the bridge and hills are behind, and a round minimap is at the bottom left. If the mouse does not turn the view, click the picture. Then use the keys below to move. Four vehicles are parked in the street behind you, to the south: a hatchback, a locked saloon, a van and a motorbike. Walk up to one and press F to drive it. You can also take a car from the traffic: walk up to one that waits, for example at the roundabout, and press F to pull the driver out. High Street starts at the roundabout and leads to the other streets of the city centre. Press F4 to fly around.

### Try something out

Addresses with a setting, such as those below, skip the title screen and start a new game at once.

The time moves on by itself: a game day takes 48 minutes. To see another hour, add it to the address, for example <http://localhost:5173/?time=17:15> for sunset or <http://localhost:5173/?time=21:00> for night. To watch a whole day in two minutes, open <http://localhost:5173/?day-minutes=2>.

The weather changes by itself too, and it often rains. To keep one weather, add it to the address, for example <http://localhost:5173/?weather=heavyRain&time=21:00>. The others are `clear`, `brokenCloud`, `overcast`, `drizzle`, `fog` and `storm`.

The River Usk rises and falls 6 metres with the game's clock. High water is at 07:30 and low water at about 13:45 on the first day. To hold it at one height, add `tide=high` or `tide=low`, for example <http://localhost:5173/?tide=low>.

The first time, the game measures your graphics card for a few seconds behind the loading screen and picks low, medium or high quality. To change it, press Esc and open Settings. To try one without keeping it, add it to the address, for example <http://localhost:5173/?graphics=low>.

To meet the police at once, open <http://localhost:5173/?wanted=2>. Two patrol cars come for you within half a minute or so. Stand still and you are arrested, or take a car and lose them. Any number of stars from 1 to 6 works.

To try the shops with money in your pocket, open <http://localhost:5173/?money=5000>.

To try a stunt jump, open <http://localhost:5173/?jump=m4>. You stand beside a fast car. Get in with F, hold W, steer straight at the ramp and land on your wheels. Ramps on the map show all fifteen, and the Stats tab of the pause screen keeps your longest jumps.

Thirty red dragons are hidden near the notable places. Walk up to one to take it. The Stats tab lists the places that still have one. To see the first at once, open <http://localhost:5173/?dragon=castle>.

To try a race, open <http://localhost:5173/?race=bridges>. Get into the fast car with F, press E in the amber light, and drive through the lights ahead of the others. Hold Z to give up. There are four races, with chequered flags on the map, and three time trials, with stopwatches. Their icons and those of the jumps are grey until you win a medal there, and then bronze, silver or gold.

Two jobs go on for as long as you like. Hold Z in a taxi to pick people up and drive them home for money, or in a police car to chase criminals. Hold Z again to stop. The police leave you alone while you chase criminals. On the map, a taxi shows where taxis wait, and a police badge where a police car stands. To try them, open <http://localhost:5173/?job=taxi> or <http://localhost:5173/?job=vigilante> and get in with F.

To see everything the on-screen display can show, with an invented player who drives around by themselves, open <http://localhost:5173/?hud-demo>.

The addresses with `/dev/` below are for trying out one part of the game. They work only while the game runs with this command instead of `npm start`:

```bash
npm run dev
```

To see the finished lighting on a whole street, by day, at night and in the rain, open <http://localhost:5173/dev/lighting>.

To try out every movement, open <http://localhost:5173/dev/gym>. It is a hall with stairs, slopes, gaps, walls, ladders and a pool. Its menu takes you to each of them.

To try out getting in and out, open <http://localhost:5173/dev/doors>. It has a row of vehicles: open ones, a locked one, one with a driver to pull out, one beside a wall, two golf buggies, and one of every other vehicle, up to an articulated lorry, an ambulance and a motorbike.

To try out the weapons and taking cover, open <http://localhost:5173/dev/range>. It is a shooting range with people and boards at 5, 25 and 80 m, walls to hide behind and two cars. Rounds never run out there.

To see people being hit by cars at 15, 30 and 60 km/h, open <http://localhost:5173/dev/falls> and press its buttons.

To test how vehicles drive, open <http://localhost:5173/dev/track>. It is a test track with every vehicle of the game, cones, a hill, a jump, kerbs and ledges. Choose Port City in its menu to drive on the real streets. Click the picture first, then use the keys below. There, R puts the car back on its wheels. The game is silent until your first click, because browsers allow no sound before it. Then you hear the city and the car, and E sounds the horn.

To hear every sound by itself, and an engine with a throttle, open <http://localhost:5173/dev/audio>. To hear everything that people can say, open <http://localhost:5173/dev/voices>.

To crash, shoot and blow up cars at the press of a button, open <http://localhost:5173/dev/crash>. To see eight cars explode in the street, and how fast the game runs meanwhile, open <http://localhost:5173/?blast-demo>.

Leave the Command Prompt window open while you play. To stop the game, press `Ctrl+C` in it.

### Update to the latest version

Stop the game with `Ctrl+C` if it is running. In the `GTA-Port-City` folder (`GTA-Newport` if you cloned it before the repository was renamed), run:

```bash
git pull
```

```bash
npm ci
```

```bash
npm start
```

### Controls

These work now:

| Key | What it does |
| --- | --- |
| Click | Lets the mouse turn the camera |
| Esc or P | Opens the pause screen, with the map, saved games, settings, controls and statistics, and closes it again. If the mouse stays free, click the game. |
| M | Opens the pause screen at the map, and closes it again. Does nothing while the free camera is on. |
| Mouse, on the map | Point at a marker to see what the place is and what it offers. Click the marker, or the button on its card, to set it as your destination, and again to remove it. Click anywhere else to set a waypoint, or click the waypoint to remove it. Drag to move and scroll to zoom. |
| Arrow keys and Enter, on the map | Move a crosshair, open the card of the marker beside it, and set or remove the destination. `+` and `-` zoom. On a gamepad, use the left stick, A and the triggers. |
| Tab, held | Opens the weapon wheel. Move the mouse towards a weapon and let go. Also shows the street, money and time |
| Tab, tapped | Takes out the last weapon again |
| F3 | Shows performance figures |
| F4 | Starts and stops the free camera. The keys are shown on screen. |

On foot:

| Key | What it does |
| --- | --- |
| W A S D | Walk. In the water, swim |
| Mouse | Look around |
| Left Shift, held | Run, and after a second sprint |
| Space | Jump. In front of a wall up to 2 m high, vault it or climb on to it. On a ladder, let go |
| Z | Crouch, and stand up again. Hold it to begin or end a job in a taxi or police car, or to give up a race |
| E | Use what the screen offers |
| Right mouse button, held | Aim. The view turns to someone near the crosshair |
| Left mouse button | Shoot, hit or throw |
| R | Reload |
| Q | Take cover behind the nearest wall, car or bin. There, aim to come out, shoot without aiming to fire blindly, and press Q towards the next cover to run to it. Space, or walking away, leaves it |
| C, held | Look back |
| V | Change how far away the camera is |
| F | Get into the nearest vehicle. Move away to change your mind |

Walk up to a ladder to climb it. Up and down are W and S.

At the Transporter Bridge, at the end of Brunel Street in Pill, walk or drive on to the gondola and wait for the gates to close. Press E at the bell on either bank to call it, or at the desk on board to send it off or stop it. The stairs lead to the walkway across the top.

Trains stop for a quarter of a minute at Port City station, at Tipside Halt off Cardiff Road and at Mayday Parkway off Somerton Road. Walk in when the doors open. You can walk about inside while the train moves, or drop on to its roof from a footbridge. Each way has a train every six minutes, and some are freight trains, which do not stop. Do not park on the track.

In a vehicle:

| Key | What it does |
| --- | --- |
| W A S D | Accelerate, brake and steer. S also reverses |
| Mouse | Look around |
| Space | Handbrake |
| F | Stop and get out. At speed, jump out |
| V | Change the camera: behind, close behind, on the bonnet, or from the roadside |
| Right mouse button, held | Aim a pistol or submachine gun out of a side window. Look to the side first |
| Left mouse button | Shoot out of a side window |
| R | Reload |
| C, held | Look back |
| E | Horn. In the light in front of a garage: drive in |
| H | Headlights |

A motorbike throws you off in a crash. Press F beside it to pick it up and get back on.

If the driver's door is blocked, you use the other one. You break the window of a locked car.

You start with £250 and your fists. Your money and your health, out of 100, are always at the top right. Lights on the pavement show the doors that you can use, and the map shows them too: a gun for weapon shops, a t-shirt for clothes shops, garages and safehouses. Stand in one and press E. In the list, use the arrow keys and Enter, the mouse, or the left stick and A, and leave with Esc or B.

- **Money** lies where people have died, and here and there in quiet corners, new every day. With a weapon in your pocket you can also rob the till of a clothes shop. The police hear of it, and the shop stays shut for a day.
- **Bang to Rights** sells weapons, rounds and stab vests, on Commercial Street, Chepstow Road and Cardiff Road. Look for the black front, the guns behind bars and the big yellow pistol over the pavement. The list shows what type each weapon is.
- **Clothes** come from three shops, and each sells its own. PC Sports on Buyers Walk has tracksuits, trainers and caps. The Rowdy Parade Club Shop, by the gates of the ground on Rodney Road, has the shirts and caps of Port City Wyverns and Port City Town. Previous, at Spitty Retail Park, has shirts, jumpers, coats, suits and smart shoes. You see everything on you before you pay.
- **Dragon Resprays** paints and repairs your car, and the police stop looking for you if none of them has just seen you. One is in the yard east of Commercial Street, and one on Wharf Road in Mayday. The map shows both as a spray can. Drive into the light and press E.
- **The lock-up garage** behind Wharf Road keeps four cars, with their colour and every dent.
- **Safehouses:** a flat at the Old Roundabout, a terraced house on Cardiff Road by Port City Park, and a suite at Gaelic Manor. Sleep there until morning or evening, or change clothes. Sleep brings back all your health at once. Without it, your health climbs back to 100 by itself, starting 7 seconds after you were last hurt.

**Saving.** The game saves by itself every two minutes, when you leave the page, when you exit to the title screen, and when you sleep in a safehouse. The next time you open it, choose Continue on the title screen to go on from your latest save. To save by hand, press Esc and open Saves: there are three slots, and each can be loaded, deleted, exported to a file, or filled from one. New game is there too, and **Exit game** goes back to the title screen, where Continue takes you back to where you were. Buttons that would lose something ask you to press twice.

- You cannot save while the police are after you. Exit game then asks twice, because you lose what you have done since the last save.
- A saved game puts you where you stood, on foot. If you were driving, only cars in the lock-up garage come back.
- Saves belong to one browser on one computer, and clearing its data for `localhost` deletes them. Export a save to keep or move it.
- With a setting in the address for trying something out, such as `?money=5000` or `?time=21:00`, a new game starts and does not save by itself. Your own saves stay as they are. Exit game leads from there to the title screen of the normal game.

**Settings** are in the pause screen too, and on the title screen: picture quality, sharpness, field of view, volumes, look sensitivity, camera shake, text size and subtitles. They count at once and are kept.

Weapons are a rounders bat, a kitchen knife, a pistol, a submachine gun, a shotgun, a rifle and petrol bombs. Cars dent, smoke, burn and explode. Get away from one that is on fire.

People who see you commit a crime call the police after a few seconds, unless you stop them. Then stars appear at the top right, and a blue circle on the minimap shows where the police look for you. Leave the circle and stay out of sight until the stars are gone. The more you do, the more stars you get, up to six. Port City Docks are private: a guard who sees you there tells you to leave, and calls the police if you are still there 20 seconds later. Up to two stars, officers have batons and stun guns. From three stars some have guns, and road blocks with spikes stand on your way. A helicopter comes at four stars, and the bridges close at five. An arrest costs you a fine and all your weapons, and you are let go in Wastegate Square.

People talk: walk up to someone in the street, run into them or take their car to hear what they think. What they say is also written at the bottom of the screen. To turn that off, or to change the volume of voices, press Esc and open the settings.

If you die, you wake up outside Port City Hospital four seconds later and £50 poorer.

The controls list Q in a vehicle for a radio, but there is no radio, so it does nothing. A gamepad with the Xbox layout works too, and can be plugged in at any time.

### Common problems

| Problem | Fix |
| --- | --- |
| `'git'` or `'npm' is not recognized` | Install Git or Node.js, then open a new Command Prompt. |
| PowerShell says `running scripts is disabled on this system` | Use Command Prompt instead of PowerShell. |
| `Unsupported engine` warning, or `npm start` fails with an error about `.ts` files | Run `node -v`. If the version is not one listed above, install Node.js 24 LTS. |
| `npm ci` fails with `EPERM` or `EBUSY` | The game is still running in another window. Stop it with `Ctrl+C`, then run `npm ci` again. |
| `Something is running at http://localhost:5173/ already`, or `Port 5173 is already in use` | The game is already running in another window. Use that one, or stop it with `Ctrl+C`. |
| The page says that there is no WebGPU, or that it cannot reach the graphics card | Follow the steps on the page. Use an up-to-date Chrome or Edge, and in its settings, under System, turn on graphics acceleration and restart it. Update your graphics driver. |
| `npm start` opens another browser | Open <http://localhost:5173> in Chrome or Edge yourself, or make one of them the default browser. |
| An address with `/dev/` opens the game instead | Stop the game with `Ctrl+C` and run `npm run dev`. |
| Continue and Load game are missing | This browser has no saved games. They belong to the browser in which you played, and to the address `localhost:5173`. |
| The browser could not save | Its disk may be full, or it is a private window, which keeps nothing. Use an ordinary window. |
| There is no sound | Click the picture once. Then check that the tab is not muted: right-click it to see. |
| `git pull` says local changes would be overwritten | Run `git stash`, then `git pull` again. This sets your changes aside; `git stash pop` brings them back. |

## Development

| Command | What it does |
| --- | --- |
| `npm start` | Builds the game if something has changed, serves it and opens the browser. `npm start -- --no-open` leaves the browser alone |
| `npm run dev` | Runs the game and reloads it when a file changes |
| `npm run build` | Builds the game into `dist/` |
| `npm run typecheck` | Checks types |
| `npm run lint` | Checks code style and common mistakes |
| `npm test` | Runs the unit tests |
| `npm run assets` | Rebuilds game assets whose source changed, then checks them all. Only needed when you change an asset. See [`tools/assets/README.md`](tools/assets/README.md) |
| `npm run assets:register` | Lists the downloads to make by hand, and records the ones you have saved in `assets/raw/` |
| `npm run map:validate` | Checks the map data in `data/map/` |
| `npm run map:render` | Draws the map data as `data/map/map.svg` |
| `npm run terrain:build` | Rebuilds the ground after a change to the map or to `data/terrain/terrain.json`. See [`data/terrain/README.md`](data/terrain/README.md) |
| `npm run roads:build` | Rebuilds the lanes and paths that traffic and people follow. Run it after `npm run terrain:build`. See [docs/roads.md](docs/roads.md) |
| `npm run crowd:build` | Rebuilds where pedestrians can walk. Run it after changing roads, terrain, buildings, props or places to go. See [docs/pedestrians.md](docs/pedestrians.md) |
| `npm run shot` | Takes pictures of the game without a graphics card. Needs `npx playwright-core install chromium` once |
| `npm run bench` | Measures the game's speed in Chrome or Edge |

[docs/art-direction.md](docs/art-direction.md) describes the look of the game and lists its materials. With the game running, <http://localhost:5173/dev/materials> shows them.

[docs/centre.md](docs/centre.md) explains how the city centre is laid out and how to change it: edit `data/districts/centre/plan.json`, then run `node tools/districts/build.ts centre`. [docs/districts.md](docs/districts.md) explains how to add another district.

[docs/riverfront.md](docs/riverfront.md) does the same for the riverfront, Clarence Place and Rowdy Parade.

[docs/maindee.md](docs/maindee.md) describes Mayday and George Street Bridge.

[docs/station.md](docs/station.md) describes the station, its surroundings, and where trains stop.

[docs/railway.md](docs/railway.md) describes the railway: its trains, timetable and halts, and how the player is carried along.

[docs/transporter.md](docs/transporter.md) explains the Transporter Bridge: how its gondola runs, and how to draw thin steel that does not flicker.

[docs/celtic.md](docs/celtic.md) describes Gaelic Manor and its golf course, and how to lay grass on a slope.

[docs/caerleon.md](docs/caerleon.md) describes Caerlegion, its Roman remains and its High Street, and how to change a house there.

[docs/tredegar.md](docs/tredegar.md) describes Treadagain House, its gardens and the western suburbs.

[docs/spytty.md](docs/spytty.md) describes Spitty, the Velodrome, the steelworks and the levels.

[docs/stowhill.md](docs/stowhill.md) describes Stow Drive, the Civic Centre, Port City Hospital and Port City Park, with the short cuts between them.

[docs/ring.md](docs/ring.md) describes the ring road: the M4, the tunnels, the A48 and City Bridge.

[docs/roads.md](docs/roads.md) explains how the roads are made, and what traffic, people and weather can use from them.

[docs/buildings.md](docs/buildings.md) explains how districts make buildings. <http://localhost:5173/dev/buildings> shows every style, by day and night, with its draw calls. Drag to look around.

[docs/streaming.md](docs/streaming.md) explains how the city loads around the player, and how to put things on the map. <http://localhost:5173/dev/streaming> fills the map with made-up streets and drives round the ring road at 180 km/h to test it.

[docs/sky.md](docs/sky.md) explains the time of day, the sky and the light, and how to look at any hour, season or weather.

[docs/weather.md](docs/weather.md) explains how the weather changes, how rain and wet streets are drawn, and how to make other things wet.

[docs/water.md](docs/water.md) explains the river, its tide, and how things float, swim and climb out. <http://localhost:5173/dev/water> lets you throw a car, a person or a crate into it, and measures how much graphics time it takes.

[docs/lighting.md](docs/lighting.md) explains shadows, lamps, bounced light and post-processing, and how to add a lamp.

[docs/props.md](docs/props.md) explains the street furniture and planting, and how to place them. With the game running, <http://localhost:5173/dev/props> shows them.

[docs/crime.md](docs/crime.md) has the rules of the wanted level: who notices a crime, how to get away and how an arrest works.

[docs/police.md](docs/police.md) explains how the police chase the player, and what each star brings.

[docs/activities.md](docs/activities.md) explains the stunt jumps, dragons, races, taxi and vigilante, and how to add or move one.

[docs/saves.md](docs/saves.md) explains saved games and settings, and how to save something new.

[docs/economy.md](docs/economy.md) explains money, shops, garages and safehouses, how to add one, and how to show a menu.

[docs/characters.md](docs/characters.md) explains how to make and dress people. With the game running, <http://localhost:5173/dev/characters> shows them; add `?view=roles` or `?view=player` to its address for other views.

[docs/traffic.md](docs/traffic.md) explains how the other cars drive, and how many there are.

[docs/vehicles.md](docs/vehicles.md) explains how vehicles drive, how to add one and how to tune it. <http://localhost:5173/dev/track> is the test track, and <http://localhost:5173/dev/doors> the place to try getting in and out. [docs/vehicle-spec.md](docs/vehicle-spec.md) explains how they are modelled and drawn, and <http://localhost:5173/dev/vehicles> shows them up close in a street, with their doors, lights and colours.

[docs/damage.md](docs/damage.md) explains how vehicles dent, burn and explode, and [docs/effects.md](docs/effects.md) how to ask for fire, smoke, sparks and debris. <http://localhost:5173/dev/crash> is the place to try them.

[docs/audio.md](docs/audio.md) explains how to make a sound, how to add one, and how the test on <http://localhost:5173/dev/audio> looks for clicks.

[docs/voices.md](docs/voices.md) explains what people say, how to add a line, and how the voices are made. <http://localhost:5173/dev/voices> plays every line.

[docs/player.md](docs/player.md) explains how the player and the camera move, and how to make things that the player can use or climb. <http://localhost:5173/dev/gym> is the place to try it.

[docs/pedestrians.md](docs/pedestrians.md) explains how people on foot behave, and what other parts of the game can ask them.

[docs/weapons.md](docs/weapons.md) explains the weapons and cover, how other people shoot and get hurt, and how to add a weapon. <http://localhost:5173/dev/range> is the shooting range.

[docs/health.md](docs/health.md) explains health, armour, falling over and dying. <http://localhost:5173/dev/falls> has buttons that send cars, bats and blasts at someone, or at you.

[docs/animation.md](docs/animation.md) explains how to animate people. <http://localhost:5173/dev/animation> lets you walk, run, jump and aim with the player, and lists the keys. Its menu shows every movement and clip, and the processor time of 80 people.

With `npm run dev` running, <http://localhost:5173/dev/spike> opens the renderer test: a made-up city with a benchmark that compares graphics settings. [Decision 001](docs/decisions/001-renderer.md) records what was chosen and why.

<http://localhost:5173/dev/terrain> measures how much graphics time the terrain takes.

[tools/shot/README.md](tools/shot/README.md) explains the shot and bench tools.

Every pull request must pass the type check, lint, tests and build. The backlog and the shared rules are in the [issues](https://github.com/ben-hockley/GTA-Port-City/issues); start with [the shared rules](https://github.com/ben-hockley/GTA-Port-City/issues/58).

## Credits

Everything that others made, with its source, licence and any changes, is listed in [`assets/manifest.json`](assets/manifest.json). In short:

| What | By | Licence |
| --- | --- | --- |
| Streets and places on the map | Adapted from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors | ODbL |
| Hills | [DataMapWales](https://datamap.gov.wales/), Welsh Government and Natural Resources Wales. Contains Natural Resources Wales information © Natural Resources Wales and database right. Contains public sector information licensed under the Open Government Licence v3.0 | [OGL v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) |
| Photographs of walls, roads, roofs and plants | [Poly Haven](https://polyhaven.com/): Dimitrios Savva, Dario Barresi, Charlotte Baglioni, Jenelle van Heerden, Sergej Majboroda, Rob Tuytel, Amal Kumar, Rico Cilliers and James Ray Cock. [ambientCG](https://ambientcg.com/) | CC0 |
| Characters and their clothes | The MakeHuman community. [`assets/characters/CREDITS.md`](assets/characters/CREDITS.md) names everyone | CC0 and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Movements | [Adobe Mixamo](https://www.mixamo.com/), and [Quaternius](https://quaternius.com/) | Mixamo's terms, and CC0 |
| Sounds | Joseph Sardin, [BigSoundBank](https://bigsoundbank.com/) | CC0 |
| Voices | Google's recordings of English dialects ([OpenSLR 83](https://www.openslr.org/83/)), spoken by Chatterbox (Resemble AI), and Piper's Welsh voice bu_tts (Bangor University). The clips were changed, and are shared under the same licence | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Lettering | Barlow by Jeremy Tribby, and the fonts of the shop signs, from [Fontsource](https://fontsource.org/) | OFL 1.1 |
| Code | [three.js](https://threejs.org/), [Rapier](https://rapier.rs/) and [recast-navigation](https://github.com/isaac-mason/recast-navigation-js) | MIT, Apache 2.0 and MIT |

The logo and the pictures of the loading screen are the project owner's. The rest was made for this game.
