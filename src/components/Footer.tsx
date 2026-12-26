export function Footer() {
  return (
    <footer className="hn-footer">
      <div className="hn-footer-links">
        <span>
          Data mirrored from{' '}
          <a href="https://headyversion.com/" target="_blank" rel="noopener noreferrer">
            headyversion.com
          </a>
        </span>
        <span>|</span>
        <a
          href="https://github.com/TJSolecki/headyversions"
          target="_blank"
          rel="noopener noreferrer"
        >
          github
        </a>
        <span>|</span>
        <a href="https://relisten.net/grateful-dead" target="_blank" rel="noopener noreferrer">
          relisten
        </a>
        <span>|</span>
        <a
          href="https://archive.org/details/GratefulDead"
          target="_blank"
          rel="noopener noreferrer"
        >
          internet archive
        </a>
      </div>
    </footer>
  );
}
