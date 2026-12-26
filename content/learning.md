---
title: What I've learned so far
lede: Notes from the shop floor. Open a topic for the details.
---

## Medical gas pipeline systems (MGPS)
summary: Gases, pressures and how a hospital pipeline is laid out
poster: img/posters/po-mgps-p.jpg

An MGPS is a central system that delivers medical gases and vacuum safely through a hospital. At UMed I work on its components: gas outlets, flowmeters, regulators, manifolds and copper end pipes, with pressure, leak and flow checks.

### Distribution flow
1. Central gas supply: cylinder manifold or gas plant
2. Pressure regulation: pressure reduction and control
3. Pipeline distribution: dedicated pipelines
4. Zone valves and alarms: isolation and monitoring
5. Medical gas outlets: connection to equipment

### Gases and typical pressures
| Gas or service | Use | Nominal pressure | NFPA 99 colour | Cylinder colours |
|---|---|---|---|---|
| Oxygen (O₂) | Respiratory support | 4 bar (400 kPa) | Green | Body graphite black, shoulder white |
| Medical air | Ventilation and respiratory care | 4 bar (400 kPa) | Yellow | Body French grey, shoulder white and graphite black quarters |
| Nitrous oxide (N₂O) | Anaesthesia | 4 bar (400 kPa) | Blue | Body and shoulder French blue |
| Surgical air | – | 7 bar (700 kPa) | – | – |
| Carbon dioxide (CO₂) | Specialised surgical use | – | Gray | Body and shoulder French grey |
| Nitrogen (N₂) | – | – | Black | Body French grey, shoulder graphite black |
| Medical vacuum | Suction of fluids | about −40 kPa (below atmospheric) | White | – |
| WAGD | Removes waste anaesthetic gases | – | Purple | – |
| Instrument air | – | – | Red | – |

Representative values based on HTM 02-01 guidance, as shown on my LinkedIn poster. Actual specifications vary by project and standard.

Why it matters: a well-designed MGPS gives a continuous supply, protects patients and keeps the hospital running. Biomedical engineers help design, maintain and improve these systems.

## CNC machining
summary: Axes, T, S and F codes, offsets and the machining cycle
poster: img/posters/po-d64.jpg
photos: img/shopfloor/cnc-position.jpg = FANUC control showing the axis positions and the operator panel; img/shopfloor/cnc-program.jpg = A part program on the FANUC screen; img/shopfloor/cnc-chuck.jpg = Chuck pressure gauge and the chuck and tailstock switches; img/shopfloor/cnc-clamp.jpg = Clamp pressure settings label on the machine; img/shopfloor/cnc-light.jpg = Tower light showing green while the machine runs
photos_note: My photos of the CNC machine I run at UMed.

I operate a CNC machine that produces copper end pipes used in medical gas pipeline systems. This month I'm going deeper into parameters and programming.

### Key parameters
| Code | Meaning |
|---|---|
| X, Y, Z, U | Machine axes and tool movement |
| T | Tool selection |
| S | Spindle speed (RPM) |
| F | Feed rate |

### Operation flow
1. Write the program in G-code
2. Set parameters: S, F and T
3. Run the program
4. Monitor and adjust

### Tool setting
1. Select and mount the tool: the right cutting tool in a suitable holder, such as an ER collet
2. Measure length and diameter with a preset tool setter or probe
3. Set offsets in the controller: tool length offset (TLO) and diameter offset (DIA)
4. Verify and run

Accurate tool setting prevents machining errors and improves dimensional accuracy, surface finish and repeatability.

### Machining cycle and spindle control
Tool approach, material removal, tool retract, next operation. Spindle control covers the RPM, the rotation direction and keeping the operation stable.

## Bar feeder and feeding machine
summary: Feeding brass, Teflon, aluminium and stainless steel rods into the CNC
poster: img/posters/po-barfeed.jpg
photos: img/shopfloor/feeder-panel.jpg = Bar feeder control panel with its display, F1 to F5 keys and emergency stop; img/shopfloor/feeder-channel.jpg = The long channel the bar runs along into the CNC; img/shopfloor/feeder-sensors.jpg = Feedback sensors chart on the bar feeder; img/shopfloor/feeder-dial.jpg = Adjustment dial inside the bar feeder
photos_note: My photos of the bar feeder at UMed.

The bar feeder loads raw bar and rod stock into the CNC machine so machining can run continuously and precisely. The parts made this way go into medical gas pipeline products.

### Bar feeder (horizontal)
- Feeds the material horizontally into the CNC machine.
- Loads and unloads bars and rods.
- Four function buttons control the feeding: F1 left, F2 right, F3 up, F4 down.

### Feeding machine (vertical)
1. Load the material: brass rod, SS rod or Teflon pipe.
2. Feed it vertically into the CNC machine.
3. The CNC machine cuts and machines it.
4. Unload the finished parts.

### Materials and parts
Brass rods, Teflon (PTFE) pipes and rods, aluminium rods and stainless steel rods. Parts made: nuts, bolts, rivets, ball rings, Teflon parts and other parts for MGPS products.

Key learnings: precise feeding control, efficient material handling, and how feeding keeps quality manufacturing and production flowing.

## Chuck and tailstock
summary: Holding the bar for a cut: chuck pressure, clamp size and tailstock support
poster: img/posters/po-d77.jpg
gauge: Stainless steel = 21-28 = 300-400; Brass = 15-21 = 220-300; Copper = 12-18 = 170-260; Aluminium = 12-18 = 170-260; Teflon (PTFE) = 5-10 = 70-150

Before any cut, the machine has to hold the raw material correctly.

### Chuck pressure
Too low, and the part can slip. Too high, and it can mark the part or push it out of shape.

### Clamp size
The jaws must suit the bar's diameter and shape for an even grip.

### Tailstock
Supports the free end of a long bar so it stays steady.

### Approximate chuck pressure by material
| Material | bar | psi |
|---|---|---|
| Stainless steel | 21–28 | 300–400 |
| Brass | 15–21 | 220–300 |
| Copper | 12–18 | 170–260 |
| Aluminium | 12–18 | 170–260 |
| Teflon (PTFE) | 5–10 | 70–150 |

Approximate only. Typical chuck limits are 18–31 bar (about 260–450 psi), depending on the chuck size. Always follow the machine's own chart.

### Keeping the pressure steady
Check: read the bar and psi gauge near the CNC display often. Adjust: use the regulator to hold the set pressure.

## CNC M-codes
summary: The machine's function codes, read from the plate on our CNC
poster: img/posters/po-d79.jpg
photos: img/shopfloor/cnc-mcodes.jpg = The M-code plate on the CNC machine at UMed
photos_note: My photo of the M-code plate on our machine.
codes: M00 = Program stop @ Program; M01 = Optional stop @ Program; M02 = End of program @ Program; M30 = End of main program @ Program; M98 = Sub program call @ Program; M99 = Sub program end @ Program; M03 = Spindle on, clockwise @ Spindle; M04 = Spindle on, counter-clockwise @ Spindle; M05 = Spindle stop @ Spindle; M19 = Spindle orientation @ Spindle; M20 = Spindle orientation cancel @ Spindle; M41 = Spindle low gear @ Spindle; M42 = Spindle high gear @ Spindle; M50 = Spindle lock @ Spindle; M51 = Spindle unlock @ Spindle; M07 = Coolant on @ Coolant and air; M08 = Coolant 2 on @ Coolant and air; M09 = Coolant off @ Coolant and air; M38 = Air jet on @ Coolant and air; M39 = Air jet off @ Coolant and air; M10 = Chuck declamp (release) @ Chuck; M11 = Chuck clamp (grip) @ Chuck; M16 = Chuck ID select @ Chuck; M18 = Chuck OD select @ Chuck; M27 = Chuck low pressure @ Chuck; M28 = Chuck high pressure @ Chuck; M32 = Tailstock quill forward @ Tailstock; M33 = Tailstock quill retract @ Tailstock; M93 = Tailstock body macro call @ Tailstock; M46 = Door open @ Door and safety; M47 = Door close @ Door and safety; M48 = Door open, quill retract and chuck declamp @ Door and safety; M49 = Door close, quill forward and chuck clamp @ Door and safety; M52 = Shutter open @ Door and safety; M53 = Shutter close @ Door and safety; M60 = Door interlock off @ Door and safety; M61 = Door interlock on @ Door and safety; M70 = Foot switch active @ Door and safety; M71 = Foot switch inactive @ Door and safety; M89 = Job seating confirmation @ Door and safety; M65 = Bar feeder on @ Bar feeder and parts; M88 = Bar feeder off @ Bar feeder and parts; M94 = Bar feeder macro call @ Bar feeder and parts; M34 = Parts catcher forward @ Bar feeder and parts; M35 = Parts catcher retract @ Bar feeder and parts; M29 = Rigid tapping @ Tapping; M44 = Right hand tapping @ Tapping; M45 = Left hand tapping @ Tapping; M84 = Touch probe arm forward @ Probe and axis lift; M85 = Touch probe arm retract @ Probe and axis lift; M101 = +X lift enable @ Probe and axis lift; M102 = -X lift enable @ Probe and axis lift; M103 = +Z lift enable @ Probe and axis lift; M104 = -Z lift enable @ Probe and axis lift
cycle: M11 = Clamp the chuck; M32 = Quill forward; M03 = Spindle on; M07 = Coolant on; G-code = Cut the part; M09 = Coolant off; M05 = Spindle stop; M33 = Quill retract; M10 = Release the part

G-codes move the tool. M-codes switch the machine's functions on and off. Search the codes from our machine's plate, or play one cycle.

### Same code, different machine
On our machine M10 releases the chuck and M11 clamps it. On some other lathes M10 clamps it. Read the machine's own plate and manual first.

A few codes sit on a torn part of the plate, so they are not listed here.

## Dimensional inspection
summary: Measuring a machined part with a vernier caliper and recording each reading
poster: img/posters/po-d78.jpg
caliper: yes

I measured a machined component and recorded each size on its drawing.

### What I measured
| Mark | What I measured | Caliper part |
|---|---|---|
| A | Total length | Outside jaws |
| B | Outer diameter (OD) | Outside jaws |
| C | Section length | Step face |
| D | Drill size | Inside jaws |
| E | Drill depth | Depth rod |

### How I take a reading
1. Zero check the caliper before measuring.
2. Write each reading down at once, with the unit.
3. Compare each reading with the drawing.

A typical vernier caliper reads to 0.02 mm, its least count.

### Why it matters
Records are part of quality: they show what was checked, and the result.

## SolidWorks and enclosure design
summary: 2D sketching, dimensioning and a case for my final-year project
poster: img/posters/po-encl.jpg

I'm learning SolidWorks to design a compact case for my final-year project, NasoPulse AI.

### 2D sketching and dimensioning
- Sketch tools for accurate 2D geometry.
- Smart Dimension to define size and constraints.
- Measurement tools to check distances and angles.

Workflow: start a sketch, apply dimensions, fully define the sketch, move to 3D modelling.

### 3D modelling
- Component placement inside the housing.
- Dimensional planning for a compact design.
- Enclosure design: practical, durable and easy to use.
- Sketch, model, refine, validate.

My first concept was a case for the earlier stethoscope version of the project. The case for NasoPulse AI is in progress.
