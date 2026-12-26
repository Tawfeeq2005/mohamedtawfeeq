---
id: projects
nav: Projects
featured: Final-year project
title: What I've built
lede: Medical devices, biosignals and connected healthcare. My final-year project comes first.
---

## NasoPulse AI
key: nasopulse
subtitle: Dual-site breath and pulse monitor, final-year project
status: Prototype, testing in progress
period: Final-year project, B.E. Biomedical Engineering, KPRIET, Jul 2026 – Present
team: With Navaneethakrishnan R (software)
supervisor: Dr. D. Sudarvizhi, KPR Institute of Engineering and Technology
tags: ESP32, sensor interfacing, soldering, photoplethysmography, SolidWorks (learning)
photo: img/projects/nasopulse/prototype-board-and-mask.jpg = ESP32 board and breathing mask of the prototype
drawing: img/projects/nasopulse/system-drawing.png = Drawing of the system: mask, finger sensor, ESP32 board and laptop
photos: img/projects/nasopulse/esp32-on-perforated-board.jpg = ESP32 on the perforated board with the finger sensor; img/projects/nasopulse/esp32-board-front.jpg = Front of the ESP32 board; img/projects/nasopulse/mask-with-sound-sensor.jpg = Sound sensor inside the breathing mask; img/projects/nasopulse/sound-sensor-close-up.jpg = Close-up of the sound sensor; img/projects/nasopulse/finger-sensor.jpg = Finger sensor with its four wires
note: Research prototype. Not a medical device and not clinically validated.

A finger clip shows your pulse and oxygen level, but not your breathing. NasoPulse AI is a low-cost research prototype that follows both: a sensor in a face mask hears the breath, and a light sensor on the fingertip reads the pulse and SpO2.

### The problem
Breathing is one of the first signs to change when someone falls ill, yet it is still mostly counted by eye. Bedside monitors show it, but they are costly.

### What we built
Two sensors, one board. The mask sensor listens to the breath. The finger sensor uses red and infrared light. An ESP32 reads both and sends the signals to a computer.

### My part
I worked on the hardware, the connections, the ESP32 firmware and the case. I soldered the board, wired both sensors and recorded 12 sessions with the real sensors.

### What I learned
Our first recordings were weak. The sound module could only say "sound" or "no sound", so many breaths were missed. That is why a digital microphone is the next step.

### What is next
Fit the new microphone, load the new firmware, print the case and compare the readings with a certified oximeter.

### Progress
- [x] Prototype built: a sound sensor in a face mask, a light sensor on the fingertip, one ESP32 board
- [x] 12 sessions recorded with the real sensors
- [~] Two-part case in SolidWorks
- [ ] Fit a digital microphone in the mask
- [ ] Load the new firmware
- [ ] Print the case
- [ ] Compare the readings with a certified oximeter

## Research paper
status: Under review

I submitted a conference paper on the construction and clinical use of the dual-head stethoscope. The decision is still pending and waits on my final project review.

- Biosignal acquisition
- Medical device design
- Wearable technologies
- Remote patient monitoring
- Biomedical signal processing

## MediTrack
kind: app
subtitle: Maintenance planner for hospital machines
status: Prototype, testing in progress
period: Personal project, December 2026 to present
cover: img/projects/meditrack/01_project_card_1200x630.png = MediTrack on two phones: alert list and fault report
photos: img/projects/meditrack/02_phone_alerts.png = Alert list of the engineer, sorted by urgency; img/projects/meditrack/03_phone_deadline.png = One part with its deadline and the reason for the date; img/projects/meditrack/04_phone_report_a_fault.png = Fault report. A patient is connected, so the app asks for a backup machine first; img/projects/meditrack/05_phone_record_work.png = Work record with date, serial number and test result
tags: Medical equipment management, Preventive maintenance, Web app, PostgreSQL, Role-based access, AI-assisted development
note: Student prototype with sample data. It manages machines and does not diagnose, treat or monitor patients. Not used in a hospital yet.

Hospital machines contain sensors, filters and batteries that must be changed on time. MediTrack works out the next date for each part, shows it to the right person and takes fault reports from nurses. Prototype, designed and built with AI-assisted tools.

- The earliest date counts: by time, by hours of use or by the printed expiry.
- Five roles, and each one sees its own work.
- A fault report first asks whether a patient is connected.
- 215 of 215 automatic checks passed on 26 December 2026.

## AI-based predictive gait analytics
kind: other
status: Completed
tags: Analysis, Healthcare
art: gait

Team project on recovery monitoring after lower-limb implant surgery.

## Wireless patient monitoring system
kind: other
status: Completed
tags: Arduino, Bluetooth, MATLAB
art: monitor

A second-year demonstration project. Arduino hardware sends heart rate, SpO2, temperature and ECG signals over Bluetooth. A MATLAB part uses a laptop camera and a fingertip as the sensor to extract a pulse waveform and draw an approximate ECG-style trace.

## EMG-controlled bionic hand
kind: bionic
status: Lab project
tags: EMG, Arduino, Servos, Rehabilitation
cover: img/projects/bionic-hand.jpg
cover_caption: Our prototype. Left: the palm side, with the servos, string tendons and 9 V batteries. Right: the back, with the breadboard, EMG sensor module and Arduino board.
model_note: A concept model, not built. It fits our prototype's parts into a printed hand and forearm housing. The muscle signal in the demo is simulated.

Rehabilitation Engineering lab project, team of 4, Semester 7. Skin electrodes pick up the muscle's electrical signal (EMG). The Arduino reads it and turns five servos, and each servo pulls a string that bends one finger.

### In our prototype
- Arduino board | Reads the sensor and drives the servos
- EMG sensor module | Picks up the muscle signal through skin electrodes
- 5 micro servos | One for each finger
- String tendons | Run through small tubes to each fingertip
- 2 × 9 V batteries | Power
- Breadboard and jumper wires | Connections
- Cardboard hand | The frame for this first build

### Try the live demo
Hold Flex, or the space bar, to tense the simulated muscle. Pick a grip, or start Practice: squeeze and relax on cue, the way a new user learns to control a muscle-driven hand.
