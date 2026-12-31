import mark from '../assets/mark.svg?raw'

/** The knight from the logo. Inline, so its headband can move. Decorative: the name always sits beside it. */
export const Mark = () => <span className="mark" aria-hidden dangerouslySetInnerHTML={{ __html: mark }} />
