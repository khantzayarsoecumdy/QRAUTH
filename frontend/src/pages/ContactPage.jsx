const CONTACT_METHODS = [
  {
    label: 'Call us',
    value: '09985558455',
    href: 'tel:09985558455',
    detail: 'We are happy to help with your order.',
    mark: '01',
  },
  {
    label: 'Email',
    value: 'khantzayarsoe.cumdy@gmail.com',
    href: 'mailto:khantzayarsoe.cumdy@gmail.com',
    detail: 'Send us a note and we will get back to you.',
    mark: '02',
  },
]

export default function ContactPage() {
  return (
    <main className="container contact-page">
      <section className="contact-hero">
        <div className="contact-orb contact-orb-one" />
        <div className="contact-orb contact-orb-two" />
        <span className="eyebrow">Food Flash · Here for you</span>
        <h1>Let’s talk about food.</h1>
        <p>Questions about your order, a special request, or just saying hello? We’re one message away.</p>
        <div className="contact-open">
          <span className="contact-open-mark" aria-hidden="true">✦</span>
          <span><strong>Opening time</strong><small>From 9 AM</small></span>
        </div>
      </section>

      <section className="contact-methods" aria-label="Contact Food Flash">
        {CONTACT_METHODS.map((method) => (
          <a className="contact-card" key={method.label} href={method.href}>
            <span className="contact-card-top">
              <span className="contact-mark">{method.mark}</span>
              <span className="contact-arrow" aria-hidden="true">↗</span>
            </span>
            <span className="contact-label">{method.label}</span>
            <strong>{method.value}</strong>
            <span className="muted small">{method.detail}</span>
          </a>
        ))}
        <article className="contact-card contact-location">
          <span className="contact-card-top">
            <span className="contact-mark">03</span>
            <span className="contact-arrow" aria-hidden="true">⌖</span>
          </span>
          <span className="contact-label">Find us</span>
          <strong>Ygn, Hlaign</strong>
          <span className="muted small">Come by and enjoy something delicious.</span>
        </article>
      </section>

      <p className="contact-signoff"><span aria-hidden="true">✳</span> Made with care at Food Flash</p>
    </main>
  )
}
