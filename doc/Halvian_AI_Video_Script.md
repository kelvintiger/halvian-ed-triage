# Halvian Medical Center: Live Finalist Pitch Script (Hard 7-Minute Limit)

**Format:** Live finalist pitch to Halvian's executive board and clinical leadership, hard 7-minute limit (matched 1-to-1 with Slides 1 to 13)
**Focus Area:** Intake and Triage
**Core Tool:** AI Triage Queue Dashboard with Nurse Override and Live Fairness Panel (powered by Beckman Coulter TriageGO; local AI explainer, Qwen2.5-1.5B in the demo, swappable for models such as Google's Gemma)
**Target Length:** 944 spoken words (about 6 min 30 sec total including a 75-second live demo; slides and live demo only, no video clips)
**Speakers:** Kelvin (Slides 1 to 4 and 8 to 13), Zach (Slides 5 to 7)

---

## Opening and Focus Area (0:00 to 0:30 | Slides 1 to 2)

*(KELVIN: Slides 1 to 4)*

*(Open on Slide 1. Voiceover starts immediately over Slides 1 and 2)*

Every year, 85,000 patients enter Halvian Medical Center's emergency department. Today, the median patient waits 55 minutes to see a provider, and 4.0%, roughly 3,400 people a year, leave before being seen.

Commercially insured patients wait 48 minutes, and uninsured patients wait 64 minutes. That is a 16-minute equity gap.

We chose Intake and Triage because it is the ED's front door: when manual intake slows during surges, every downstream room stalls.

---

## Section 1: AI Tool Architecture (0:30 to 1:30 | Slides 3 to 4)

*(Slide 3: Human-Led Triage, Accountability, and Real Tool Stack)*

Our core tool is an AI triage queue dashboard with nurse override and a live fairness panel. Its risk engine is Beckman Coulter TriageGO, commercialized from Johns Hopkins e-triage research across 172,000 visits.

TriageGO recommends an acuity level, while triage nurses own every clinical decision. A nurse sees the top three clinical factors behind each recommendation and can override the queue, logging a reason tag in three seconds.

If the AI is wrong, the triage nurse who confirms acuity is accountable for that patient, and the ED Medical Director is accountable for the tool. It fits our 32-room ED and four-person team: existing browsers, managed cloud, low IT upkeep.

*(Slide 4: Technical Setup, Integration, and Privacy)*

TriageGO and the fairness service pull vitals and chief complaints from Halvian's EHR through standard HL7 or FHIR APIs. Both run on HIPAA-eligible Azure or AWS under a signed Business Associate Agreement, scale for the 20% winter surge, and keep insurance out of clinical scoring.

---

## Section 2: Roadmap and Milestones (1:30 to 2:45 | Slides 5 to 7)

*(ZACH: Slides 5 to 7)*

*(Slide 5: Month 18 Goals and Tracking)*

By Month 18, we commit to cutting median door-to-provider time from 55 to 40 minutes, the walkout rate, LWBS, from 4.0% to 2.5%, and the uninsured versus commercial gap from 16 minutes to under 8, while narrowing Medicaid waits.

We track these weekly. If a metric stalls for four weeks or an equity gap widens by more than 2 minutes, we audit and recalibrate.

*(Slide 6: Phase 1 Pilot, Months 1 to 6, and Adoption)*

Phase 1 runs Months 1 through 6 on weekday daytime and evening shifts: silent shadow mode in Months 1 and 2, training in Month 3, and supervised live triage in Months 4 and 5. Month 6 is a go or no-go gate requiring zero AI safety events, 75% nurse adoption, a median wait at or under 49 minutes, and an uninsured gap at or under 12 minutes.

Veteran nurse champions co-design the screens, overrides count as feedback, and waiting room notices confirm nurses make every care decision.

*(Slide 7: Phase 2 Scale, Months 7 to 18, and Long-Term Operations)*

In Phase 2, Months 7 through 18, we tune thresholds from overrides, expand 24/7 including fast-track rooms, and stress-test the 20% winter surge. Long-term, the ED Medical Director, Nurse Manager, and a half-time informatics lead own it inside standing IT budgets, with annual retraining and retirement triggers.

---

## Section 3: Budget and ROI (2:45 to 3:45 | Slides 8 to 9)

*(KELVIN: Slides 8 to 13)*

*(Slide 8: 18-Month Budget and Hidden Costs)*

Our 18-month budget totals $680,000, $70,000 under the $750,000 cap: $320,000 in Phase 1 and $360,000 in Phase 2.

It assumes $15,000 a month for TriageGO and cloud, plus two hidden costs: $70,000 for clinician training and overtime backfill, and $75,000 for an external security review. A cheaper option using EHR rules and Microsoft Fairlearn costs $150,000 to $250,000, but static rules miss complex Level 3 risk.

*(Slide 9: ROI, Traditional Staffing, and Least Certain Assumptions)*

Traditional staffing, adding two triage nurses and two registration staff 24/7, costs $1.75 million a year.

Each 1-point LWBS drop recovers about 850 visits, or $1.275 million at $1,500 per visit. Phased over 18 months, that delivers $1.75 million in recovered revenue plus $115,000 in overtime savings. That is a $1.19 million net cash gain, 175% ROI, and Month 11 payback.

Our three least certain assumptions are lower payer collections, 3.5-hour inpatient boarding, and nurse override friction. Even at half our LWBS target, the tool pays back inside 18 months.

---

## Section 4: Risk Assessment and Mitigation (3:45 to 5:00 | Slides 10 to 11)

*(Slide 10: Clinical, Ethical, Security, and Contingency Safeguards)*

Four safeguards protect patients. First, clinical and ethical risks: Obermeyer and colleagues showed in Science that spending proxies embed racial bias, so scoring uses clinical inputs and outcomes, never payer or spending data, under a HIPAA BAA. Mandatory nurse sign-off with 3-factor explanations prevents over-reliance, and silent queue math protects bedside time.

Second, for ransomware and security, we use zero-trust access, encrypted APIs, and a five-minute vendor kill-switch.

Third, under the NIST AI Risk Management Framework, we test subgroup bias before launch, review fairness monthly, pause automatically if equity gaps widen, and review workflow if overrides exceed 30%.

Fourth, if the AI fails, a manual ESI banner keeps triage running.

*(Slide 11: If a System Is Compromised)*

Here is how that kill-switch works. If a vendor is breached, our on-call IT security engineer revokes its API credentials and disables the EHR interface within five minutes, with no approval needed, and triage drops to manual ESI. Within 15 minutes, the CISO, Privacy Officer, ED Medical Director, and Nurse Manager are notified. The Privacy Officer notifies affected patients within HIPAA's 60-day limit and reports to HHS. If Halvian's own EHR is compromised, nurses switch to paper ESI downtime forms.

---

## Section 5: Working MVP Demo (5:00 to 6:15 | Slide 12)

**[DEMO] (75 sec: Live interactive walkthrough of the AI Triage Queue Dashboard using 100% synthetic data)**

*(Narration paced over live prototype clicks)*

Here is our working prototype on synthetic data.

Open PT-1042, Lena Ortiz. Clinical rules stand in for licensed TriageGO and set her rank, and a local AI model explains it, so no patient data leaves the device. Chest tightness, heart rate 118, and 93% oxygen saturation drive her priority.

For PT-1047, the charge nurse reassesses and keeps the acuity, but sees breathing distress the vitals missed, so clicks **Move up**, chooses **Observed respiratory distress**, and saves. The log timestamps the reason and new position.

Turn on **Surge mode** and select **Rolling 4h**. Current queue shows who is waiting now; Rolling 4h shows patients a provider saw in the last four hours. An amber advisory flags a 9-minute uninsured gap versus Commercial, prompting the charge nurse to review those cases and room availability.

---

## Closing (6:15 to 6:30 | Slide 13)

*(Slide 13: Board Ask and References)*

Approve $320,000 for a six-month supervised pilot. At Month 6, the ED Medical Director brings the safety, adoption, wait-time, and equity results back to this board before it releases the remaining $360,000. Clinicians stay in charge of every decision. Thank you.
