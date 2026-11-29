import { useEffect, useRef } from 'react';
import heroImg from '../../assets/images/hero.png';
import '../../assets/motions/moadream-confetti.js';
import '../../assets/motions/moadream-motion.js';
import FundingCard from '../../components/FundingCard.jsx';
import './Home.css';

const fundings = [
    {
        day: 'D-4',
        type: '내가 연 펀딩',
        title: '지윤 생일 선물',
        current: '87,000원',
        target: '189,000원',
        percent: 46,
    },
    {
        day: 'D-8',
        type: '참여한 펀딩',
        title: '민호의 캠핑 의자',
        current: '86,000원',
        target: '120,000원',
        percent: 71,
        joined: true,
    },
];

const wishes = [
    { icon: '🎧', title: '노이즈캔슬링 무선 헤드폰', price: '389,000원' },
    { icon: '☕', title: '핸드드립 커피 입문 세트', price: '68,000원' },
    { icon: '🛏️', title: '워싱 리넨 침구 세트', price: '149,000원' },
];

export default function Home() {
    const heroRef = useRef(null);
    const textRef = useRef(null);
    const moguRef = useRef(null);

    useEffect(() => {
        const hero = heroRef.current;
        const text = textRef.current;
        const mogu = moguRef.current;
        if (!hero || !text || !mogu || !window.MoadreamMotion) return undefined;

        const animation = window.MoadreamMotion.screens.home({ text, mogu, hero });
        return () => {
            animation.stop();
            hero.__moadreamConfetti?.stop();
        };
    }, []);

    return (
        <main className="content-scroll">
            <section className="hero" ref={heroRef}>
                <div className="text" ref={textRef}>
                    <div className="div">
                        <p>친구에게 줄 선물, 함께 준비해요</p>
                    </div>
                    <div className="spacer" />
                    <a className="actions-button" href="#fundings">
                        <span className="label">펀딩 열기</span>
                    </a>
                </div>
                <div className="brand-mogu" ref={moguRef}>
                    <img className="image" src={heroImg} alt="모아드림 선물 캐릭터" />
                </div>
            </section>

            <section className="section" id="fundings">
                <div className="row">
                    <h2 className="div2">진행 중인 펀딩</h2>
                    <a className="div3" href="#fundings">
                        전체 보기
                    </a>
                </div>
                {fundings.map((funding) => (
                    <FundingCard key={funding.title} {...funding} />
                ))}
            </section>

            <section className="section">
                <div className="row">
                    <h2 className="div2">내 위시리스트</h2>
                    <a className="div3" href="#wishlist">
                        전체 보기
                    </a>
                </div>
                <div className="row3" id="wishlist">
                    {wishes.map((wish, index) => (
                        <article className="wish-tile" key={wish.title}>
                            <div className={`wish-art wish-art-${index}`} aria-hidden="true">
                                <span>{wish.icon}</span>
                            </div>
                            <div className="div7">{wish.title}</div>
                            <div className="wish-price">{wish.price}</div>
                        </article>
                    ))}
                </div>
            </section>

            <footer className="footer2">
                <div className="box2" />
                <div className="group">
                    <nav className="row4" aria-label="고객 지원">
                        <a className="div9" href="#terms">
                            이용약관
                        </a>
                        <a className="div10" href="#privacy">
                            개인정보처리방침
                        </a>
                        <a className="div9" href="#support">
                            고객지원
                        </a>
                    </nav>
                    <div className="moadream">모아드림은 결제를 대행하거나 돈을 보관하지 않아요. © MOADREAM</div>
                </div>
            </footer>
        </main>
    );
}
