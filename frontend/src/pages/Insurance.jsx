import { Link } from "react-router-dom";

import "./Insurance.css";

const CHECKLIST = [
    {
        icon: "💰",
        title: "Sum insured",
        text: "The maximum your insurer pays in a year. Check it is enough for a serious illness, not just a small procedure."
    },
    {
        icon: "🛏️",
        title: "Room-rent limit",
        text: "Some policies cap the room rent. A costlier room can reduce what the insurer pays for other charges too."
    },
    {
        icon: "⏱️",
        title: "Waiting periods",
        text: "Existing conditions and some treatments are usually covered only after a waiting period. Ask how long."
    },
    {
        icon: "🚫",
        title: "Exclusions",
        text: "Read what is not covered. Common examples are cosmetic treatment and some pre-existing conditions."
    },
    {
        icon: "🤝",
        title: "Co-payment",
        text: "A co-pay means you pay a fixed share of every claim yourself. Check whether your policy has one."
    },
    {
        icon: "🏥",
        title: "Network hospitals",
        text: "Cashless treatment works at the insurer's network hospitals. Ask your insurer if your hospital is on the list."
    }
];

const DOCUMENTS = [
    "Your policy document or e-card, and the policy number",
    "A photo ID, such as Aadhaar",
    "The doctor's note advising admission, with the diagnosis",
    "Earlier reports and prescriptions (you can keep them in My Records)",
    "The hospital's cost estimate for the treatment"
];

const FAQS = [
    {
        q: "What does \"cashless\" mean?",
        a: "At a network hospital, the hospital bills your insurer directly after approval, so you pay only the amounts your policy does not cover. This usually needs approval before planned admission."
    },
    {
        q: "What is reimbursement?",
        a: "You pay the hospital first and then send the bills and reports to your insurer to claim the money back. It works at any hospital, but you need the money up front and must keep every document."
    },
    {
        q: "What is a TPA?",
        a: "A third-party administrator is a company that handles claims on behalf of some insurers. Your policy document says whether yours uses one."
    },
    {
        q: "Does insurance cover doctor visits (OPD)?",
        a: "Many standard policies cover hospital stays only. Some plans add outpatient cover, usually with limits. Check your policy before assuming a consultation is covered."
    },
    {
        q: "Do I need approval before planned treatment?",
        a: "For cashless treatment, usually yes. Ask the hospital's insurance desk to send the approval request to your insurer, and do it before the admission date."
    },
    {
        q: "What if my claim is rejected?",
        a: "Ask the insurer for the reason in writing, and fix any missing documents. If you still disagree, use the insurer's grievance process, and the insurance regulator if it stays unresolved."
    }
];


function Insurance() {

    return (
        <div className="in-page">

            {/* Header */}
            <section className="in-hero">

                <div className="in-container">

                    <span className="in-badge">🛡️ Health insurance guide</span>

                    <h1>Understand your cover before you need it</h1>

                    <p>
                        Hospital bills can be a surprise. Learn what to check in your health
                        insurance, what to ask the hospital, and how to find the cost of care
                        on MediConnect before you visit.
                    </p>

                    <div className="in-hero-actions">
                        <Link to="/hospitals" className="in-btn in-btn-primary">
                            Compare hospital prices
                        </Link>

                        <a href="#checklist" className="in-btn in-btn-light">
                            Read the checklist
                        </a>
                    </div>

                </div>

            </section>


            <div className="in-container in-body">

                <p className="in-notice">
                    This page is general information. MediConnect does not sell insurance and
                    cannot confirm that a hospital accepts your policy. Always confirm with
                    your insurer and the hospital before treatment.
                </p>


                {/* Cost on MediConnect */}
                <section className="in-section">

                    <h2>Know the cost first</h2>

                    <div className="in-grid in-grid-3">

                        <div className="in-card">
                            <div className="in-icon">🔎</div>
                            <h3>Prices on every hospital page</h3>
                            <p>Open any hospital to see its services with prices, so you can compare before you go.</p>
                        </div>

                        <div className="in-card">
                            <div className="in-icon">👨‍⚕️</div>
                            <h3>Consultation fees shown</h3>
                            <p>Each doctor&apos;s fee and experience are listed, so you can plan your visit budget.</p>
                        </div>

                        <div className="in-card">
                            <div className="in-icon">📋</div>
                            <h3>Reports in one place</h3>
                            <p>
                                Keep your reports in <Link to="/records">My Records</Link>, ready to
                                share with your doctor or attach to a claim.
                            </p>
                        </div>

                    </div>

                </section>


                {/* Checklist */}
                <section className="in-section" id="checklist">

                    <h2>Six things to check in your policy</h2>

                    <div className="in-grid in-grid-3">

                        {CHECKLIST.map((item) => (
                            <div className="in-card" key={item.title}>
                                <div className="in-icon">{item.icon}</div>
                                <h3>{item.title}</h3>
                                <p>{item.text}</p>
                            </div>
                        ))}

                    </div>

                </section>


                {/* Cashless vs reimbursement */}
                <section className="in-section">

                    <h2>Cashless or reimbursement?</h2>

                    <div className="in-grid in-grid-2">

                        <div className="in-card in-card-accent">
                            <h3>Cashless</h3>

                            <ul>
                                <li>Treatment at your insurer&apos;s network hospital</li>
                                <li>The hospital bills the insurer directly</li>
                                <li>You pay only what the policy does not cover</li>
                                <li>Planned treatment needs approval first</li>
                            </ul>
                        </div>

                        <div className="in-card">
                            <h3>Reimbursement</h3>

                            <ul>
                                <li>Works at any hospital</li>
                                <li>You pay first, then claim the money back</li>
                                <li>Keep every bill, report and receipt</li>
                                <li>Payment can take some time</li>
                            </ul>
                        </div>

                    </div>

                </section>


                {/* Government schemes */}
                <section className="in-section">

                    <h2>Government health schemes</h2>

                    <div className="in-card in-scheme">

                        <div>
                            <h3>Ayushman Bharat PM-JAY</h3>

                            <p>
                                A government scheme that gives eligible families cashless cover for
                                listed hospital treatment at empanelled hospitals, up to ₹5 lakh per
                                family per year. Senior citizens aged 70 and above can also be covered.
                                States may run their own schemes too.
                            </p>

                            <p className="in-muted">
                                Rules can change. Confirm eligibility and the current benefits on the
                                official site.
                            </p>
                        </div>

                        <a
                            href="https://pmjay.gov.in"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="in-btn in-btn-primary"
                        >
                            Check eligibility ↗
                        </a>

                    </div>

                </section>


                {/* Documents */}
                <section className="in-section">

                    <h2>Keep these ready for admission</h2>

                    <div className="in-card">
                        <ul className="in-checks">
                            {DOCUMENTS.map((item) => (
                                <li key={item}>{item}</li>
                            ))}
                        </ul>
                    </div>

                </section>


                {/* FAQ */}
                <section className="in-section">

                    <h2>Common questions</h2>

                    <div className="in-faq">

                        {FAQS.map((item) => (
                            <details key={item.q}>
                                <summary>{item.q}</summary>
                                <p>{item.a}</p>
                            </details>
                        ))}

                    </div>

                </section>


                {/* Call to action */}
                <section className="in-cta">

                    <div>
                        <h2>Ready to plan your care?</h2>
                        <p>Find a hospital, compare prices and book a doctor in a few clicks.</p>
                    </div>

                    <Link to="/hospitals" className="in-btn in-btn-light">
                        Find hospitals
                    </Link>

                </section>

            </div>

        </div>
    );
}

export default Insurance;
