export default function FundingCard({ day, type, title, current, target, percent, joined = false }) {
    return (
        <article className="funding-card">
            <div className="row2">
                <div className="box">
                    <div className="image-mogu-image-png" aria-hidden="true" />
                </div>
                <div className="info">
                    <div className="meta">
                        <span className={joined ? 'd-day2' : 'd-day'}>
                            <span className={joined ? 'd-8' : 'd-4'}>{day}</span>
                        </span>
                        <span className={joined ? 'div5' : 'div3'}>{type}</span>
                    </div>
                    <div className="div4">{title}</div>
                    <div className="funding-amount">
                        {current} / {target}
                    </div>
                </div>
                <span className="funding-chevron" aria-hidden="true">
                    ›
                </span>
            </div>
            <div className="progress">
                <div
                    className="track"
                    role="progressbar"
                    aria-label={`${title} 모금 달성률`}
                    aria-valuenow={percent}
                    aria-valuemin="0"
                    aria-valuemax="100"
                >
                    <div className="bar" style={{ width: `${percent}%` }} />
                </div>
            </div>
            <div className="footer">
                <span className="funding-percent">{percent}%</span>
            </div>
        </article>
    );
}
