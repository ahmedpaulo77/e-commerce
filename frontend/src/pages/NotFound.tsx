import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { useLang } from '../i18n';

export default function NotFound() {
  const { t, pick } = useLang();
  return (
    <div className="container not-found-page">
      <div className="empty-panel tall">
        <span className="empty-orb">
          <Compass size={32} />
        </span>
        <span className="eyebrow">404</span>
        <h1>{pick('This page slipped off the shelf.', 'هذه الصفحة ليست على الرف.')}</h1>
        <p>{pick('The link may be old, or the page moved. Let’s get you back to the good stuff.', 'قد يكون الرابط قديمًا أو تم نقل الصفحة. لنعد بك إلى الأفضل.')}</p>
        <Link to="/" className="btn btn-primary">
          <ArrowLeft size={17} className="flip-rtl" />
          {t('navHome')}
        </Link>
      </div>
    </div>
  );
}
