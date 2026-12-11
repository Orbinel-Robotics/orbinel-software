# orbinel-software

The software side of **Kheiron**, the 6-axis desktop robot arm by Orbinel Robotics.

| Folder | What it is | Status |
|---|---|---|
| `motion/` | **Orbinel Motion**, a 3D simulator that runs in the browser: kinematics, collisions, objects, tools, interactive lessons, USB link to the real robot | in use, live at [orbinel.it/motion](https://orbinel.it/motion/) |
| `studio/` | **Orbinel Studio**, a desktop app (Electron) to write robot programs offline, simulate them and export them as `.orb` files that the robot runs on its own | working prototype |
| `parts/` | The tool and part generator used by Motion to fit tools on the robot (based on [manifold-3d](https://github.com/elalish/manifold)) | in use |
| `brand/` | Icons used by the pages. Not covered by the license, see below | |

## Run it

**Motion** is plain HTML and JavaScript, no build step. Serve the repository root with any static server and open `/motion/`:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/motion/
```

**Studio** needs Node.js 20+:

```sh
cd studio/app
npm install
npm start
```

`studio/scripts/crea-installer.sh` builds the macOS `.dmg` and the Windows `.exe` (unsigned).

## Good to know
- Code comments and the interface are mostly in Italian; English translations are welcome.
- `studio/app/js/cinematica.js` and `scena.js` are copies of the ones in `motion/js/`. If you fix the kinematics, fix both.
- The `.orb` program format is specified in the [kheiron](https://github.com/Orbinel-Robotics/kheiron/blob/main/docs/controller-kheiron.md) repository.
- **Safety:** anything that sends commands to the real robot must respect joint limits and must never bypass the hardware emergency stop.

## Contributing
Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. Security problems: see [SECURITY.md](SECURITY.md).

## License
Code: [MIT](LICENSE). Third-party libraries keep their own licenses: [three.js](https://github.com/mrdoob/three.js) (MIT) in `motion/lib` and `studio/app/lib`, manifold-3d (Apache-2.0) in `parts/lib`. `servo.stl` is a simplified display model of the Feetech STS3215 servo, used only to show the servos in the 3D view.

The names **Orbinel**, **Kheiron**, **Orbinel Motion**, **Orbinel Studio** and the Orbinel logo and icons are not covered by the MIT license: you may use and modify the code, but not the names or the logo to present your work as ours.

---

**In italiano:** il software di Kheiron. Motion è il simulatore 3D nel browser, Studio l'app per scrivere i programmi del robot senza computer collegato, Parts il generatore di utensili. Licenza MIT; nomi e logo restano di Orbinel. Per contribuire leggi CONTRIBUTING.md.
