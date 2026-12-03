# Halvian ED triage queue

A staff-facing, single-page dashboard for the Hack the Case intake and triage scenario. All records and observations are fictional. The triage nurse who confirms acuity is accountable for final triage, and the ED Medical Director is accountable for the tool.

## Run the demo

A hosted copy runs at [halvian.kelvinct.com](https://halvian.kelvinct.com). The web demo has no local LLM, so it shows rule explanations. Redeploy it with `wrangler deploy`.

Use Node.js 22 or newer. Run these commands from the project root. The project has zero npm dependencies.

```sh
npm run setup:model
npm start
```

Open [the local demo](http://127.0.0.1:4173). Setup downloads and verifies a 1.12 GB model once and installs the pinned llama.cpp binary on Apple Silicon. On other platforms, install [llama-server](https://github.com/ggml-org/llama.cpp/releases) on your PATH before starting the app. The dashboard can also connect to an already running llama.cpp server on port 4174 with `TRIAGE_EXTERNAL_MODEL=1 npm start`. Ports 4173 and 4174 can be changed using `PORT` and `TRIAGE_MODEL_PORT`.

The model loads locally, requires no API key, and processes only the allowed synthetic acuity, cue, and wait categories. The queue loads immediately while the model starts. Open a patient to see the explanation source. Identical sets of ranking factors reuse a verified explanation. A clearly labeled rule explanation is available while the model starts or if generation fails.

## Demo sequence

1. Search for **PT-1042** and open Lena Ortiz. Show nurse-assigned acuity 2, chest tightness, HR 118 bpm, oxygen saturation 93%, and the local Qwen explanation for the recommended rank. The prototype shows the observations that feed the clinical rules.
2. Search for **PT-1047** and open Amir Wallace. Select **Move up**, choose **Observed respiratory distress**, and save. Open **View full log** to show the timestamp, reason, and new position. **Move down** works the same way. **Other** requires a description. The override rate counts unique patients in the current queue with a recorded move.
3. In the **Fairness monitor**, show **Current queue** with the 48-minute Commercial median and red gaps of +18 minutes for Medicaid and +35 for Uninsured. This window shows time since arrival for patients still waiting. Switch on **Surge mode** and choose **Rolling 4h**. The simulated door-to-provider medians are 39 minutes Commercial, 43 Medicaid, 47 Medicare, and 48 Uninsured. The +9-minute Uninsured gap receives an amber advisory. Gaps strictly above 10 minutes are red.
4. Clear the search box first, because search and the filter combine and a leftover PT-1047 hides the patient. Select **LWBS risk** and open Talia Owens to show the check-in recommendation. To show intake, use **Add arrival** with fictional observations and a nurse-assigned acuity. Surge adds six patients, rooms the Immediate patient who was already waiting, and advances the simulation clock 30 minutes. A new Immediate patient arrives 4 minutes before the surge clock and ranks first. Arrival times are identical in both modes.

Browser storage retains the surge setting, demo arrivals, and override log for this browser profile. Switching surge off restores the standard simulation clock. Surge-only arrivals appear again when the surge scenario resumes. To reset for another recording, select **Reset demo** at the bottom of the page. The header also has **Español** and **Dark** toggles, and **/** jumps to search. Spanish covers the interface text, including the override and arrival forms, validation messages and notifications, and search also matches the Spanish complaint text. Patient names and the local model's explanation stay in English. Stop the local app and its model with Ctrl+C in the terminal that launched it.

## How the demo works

- **Ranking** starts from nurse-assigned acuity, adds bounded weights for up to three qualifying complaint or vital-sign cues and time already spent waiting, and protects acuity 1 in the recommendation. The final queue also reflects documented manual changes. No manual move or replayed override ranks another patient above an acuity 1 patient. Coverage is available only to the fairness calculation and patient detail.
- **LWBS** is a transparent, illustrative long-wait flag for acuity 3–5. The thresholds are 75 and 100 minutes in standard mode and 60 and 85 minutes in surge mode. Suggested actions are staff check-ins and wait updates.
- **Fairness** uses 27 synthetic waiting records, with 9 Commercial, 6 Medicare, 10 Medicaid, and 2 Uninsured. The four case percentages total 98%, so the seed represents the approximate mix with whole records. The rolling window calculates actual arrival-to-provider intervals from separate synthetic completed encounters first seen in the previous four simulated hours. Both views show cohort counts and signed gaps against Commercial.
- The prototype runs only on the loopback interface and uses browser-local demo state. The deck's EHR integration, trained production scoring, security controls, operational pause triggers, and deployment targets describe the proposed pilot. The local prototype implements the Option B ranking, explanations, flags, human overrides, and fairness check.

Run `npm test` to check payer invariance, priority and wait behavior, four-hour medians, fairness thresholds, surge flags, and manual moves.

## Project materials

The case brief and scoring rubric belong to the Hack the Case organizers and are not included.

- [Intake and triage deck](doc/Halvian_AI_Intake_Triage_Deck.pptx) and [video script](doc/Halvian_AI_Video_Script.md)
- [Qwen2.5-1.5B model card](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) and [llama.cpp inference server](https://github.com/ggml-org/llama.cpp/tree/master/tools/server)

## License

Copyright 2026 Kelvin Chang. Licensed under the [MIT License](LICENSE).
