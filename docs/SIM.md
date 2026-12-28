# The world for films, games and robots

Everything here gives the same result for the same numbers: time stands still between steps, and a picture is taken only when all ground in view has come.

## In the window (menu Make)

| What | How |
|---|---|
| One picture with depth and classes | *Picture with depth and classes* saves a zip |
| A film | Fly to a view, press **K**, repeat; then *Save the path as pictures*. Size and length are in the same menu |

A path becomes numbered files `00001.png`, `00002.png` ... and the camera of each as `.json`.

## From another program

Start `node tools/sim.mjs` (port 8765, on this computer only). It says which graphics card draws; Windows may give a browser the weak one (Settings, Display, Graphics). From Python, with `tools/earth_sim.py`:

```python
from earth_sim import Earth, DriveEnv, points
e = Earth()
e.look(lat=48.8606, lon=2.3376, up=1.7, heading=90, fov=70, time='2026-06-10T10:00:00Z')
f = e.frame()        # rgb, depth, labels, camera
p = points(f)        # each pixel in metres east, north and up of the camera

env = DriveEnv(lat=51.5007, lon=-0.1246)
seen, state = env.reset()
seen, reward, ended, cut, state = env.step([0.5, 0.0])   # gas, steer
```

## What a frame holds

| Part | Meaning |
|---|---|
| `rgb` | 8 bits a colour |
| `depth` | metres along the direction of view; infinite where there is sky |
| `labels` | 0 sky, 1 ground, 2 water, 3 street with its pavement, 4 building, 5 plant, 6 vehicle, 7 person, 8 animal, 9 sign, 10 pole, 11 barrier, 12 other object |
| `camera` | place, direction, focal length in pixels, position in metres from the centre of the Earth, axes (right, down, forward) |

Heading runs from north over east, pitch is up, roll is to the right, all in degrees. `up` is metres over the ground, `alt` metres over the sea.

## The vehicle

`vehicle` takes the nearest car, or puts one on the nearest street. `step` moves it by exactly `dt` seconds (inside: 1/120 s) in the solid world: walls, trees, parked cars, slopes and bridges. The state has place, heading, speed, `hit` (how hard it struck something, m/s) and the street: distance to its middle, half its width and the angle to it. The camera sits at `mount` (metres forward, left and up of the car, degrees of heading and pitch).

## Limits

- Hedges and bushes in gardens are part of the houses' meshes and count as building.
- Nothing else in the street moves yet: parked and driving cars, people and animals stand still in a frame.
- Weather, light and season follow the time given.
- Measured on an RTX 3050 laptop at 960 x 540: 0.02 s a step, about 0.4 s a step with picture, depth and classes. The first view of a new place takes 5 to 25 s.
