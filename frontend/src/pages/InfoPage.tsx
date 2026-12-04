import { useEffect, type ReactNode } from 'react'

// The 3 simple pages for visitors (and for Google AdSense): /about, /contact and /privacy.
// Each one in English and Arabic: /about = English, /about?lang=ar = Arabic.
// To change a text, edit TEXT below. The links are normal links, so switching page or language reloads the page.

export type InfoPageName = 'about' | 'contact' | 'privacy'
type Lang = 'en' | 'ar'

const EMAIL = 'wwiiiarabic@gmail.com'
const PAGES: InfoPageName[] = ['about', 'contact', 'privacy']

// A link to another website (opens in a new tab)
function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

const mail = (
  <a href={`mailto:${EMAIL}`} dir="ltr">
    {EMAIL}
  </a>
)

interface Section {
  heading?: string
  text?: ReactNode[] // paragraphs
  list?: ReactNode[] // a bullet list after the paragraphs
}

interface PageText {
  title: string
  updated?: string // "Last updated" line (privacy only)
  sections: Section[]
  showEmail?: boolean // the big email box (contact only)
}

interface LangText {
  pageNames: Record<InfoPageName, string>
  back: string
  pages: Record<InfoPageName, PageText>
}

const TEXT: Record<Lang, LangText> = {
  en: {
    pageNames: { about: 'About', contact: 'Contact', privacy: 'Privacy' },
    back: 'Back to the map',
    pages: {
      about: {
        title: 'About w3map',
        sections: [
          {
            text: [
              'w3map is a live map of current wars and conflicts. It brings together, in one place, what is happening on the ground: strikes and other reported events, siren alerts, areas of control and the latest news.',
            ],
          },
          {
            heading: 'What the map shows',
            list: [
              'Military sites such as bases, airports and air defence, placed from open, public sources. Locations are approximate.',
              'Strikes and other events, added by our team after checking the reports.',
              'Siren alerts, shown as they are announced on public alert channels.',
              'Fires at sea detected by satellites, from public satellite fire data.',
              'Frontlines and areas of control, drawn by our team.',
              'News headlines from Arabic and international outlets, with a link to the original article.',
            ],
          },
          {
            heading: 'How reliable it is',
            text: [
              'We review reports before publishing them, but information during a war changes fast and can be incomplete or wrong. Satellite fire detections are automatic and can include ships, gas flares or other heat sources.',
            ],
          },
          {
            heading: 'Not a safety tool',
            text: [
              'Do not use this map to make decisions about your safety. Always follow the instructions of your civil defence and official authorities.',
            ],
          },
          {
            heading: 'Corrections',
            text: [<>Seen a mistake or something missing? Write to us at {mail}.</>],
          },
        ],
      },
      contact: {
        title: 'Contact us',
        showEmail: true,
        sections: [
          {
            text: ['We read every message. Write to us about:'],
            list: [
              'A mistake on the map, or information that is missing',
              'Questions about the map or its sources',
              'Press and partnership requests',
              'Advertising',
            ],
          },
          {
            text: ['A reply can take a few days. Please do not send us sensitive personal information.'],
          },
        ],
      },
      privacy: {
        title: 'Privacy policy',
        updated: 'Last updated: 4 December 2026',
        sections: [
          {
            heading: 'Who we are',
            text: [<>w3map (w3map.net). You can reach us at {mail}.</>],
          },
          {
            heading: 'What we collect',
            text: [
              'You can use the map without an account, and we do not ask for your name or email. Our servers keep standard technical logs (such as IP address, browser type and the pages requested) for security and to keep the site running. We keep these logs for a limited time and do not sell them.',
            ],
          },
          {
            heading: 'Advertising and cookies',
            text: [
              'We use Google AdSense to show ads. Third-party vendors, including Google, use cookies to serve ads based on your previous visits to this website or other websites. Google’s use of advertising cookies enables it and its partners to serve ads to you based on your visits to this site and/or other sites on the Internet.',
              <>
                You can opt out of personalised advertising in <Out href="https://adssettings.google.com">Google’s Ads Settings</Out>. You
                can also opt out of some third-party vendors’ cookies at <Out href="https://www.aboutads.info/choices">aboutads.info/choices</Out>.
              </>,
              <>
                Learn <Out href="https://policies.google.com/technologies/partner-sites">how Google uses information from sites that use its services</Out>.
              </>,
              'Visitors from the European Economic Area, the United Kingdom and Switzerland are asked for their consent before personalised ads are shown.',
            ],
          },
          {
            heading: 'Visitor statistics',
            text: [
              <>
                We use Google Analytics to count visits and see which pages are used, such as the visitor’s country and device type. It
                uses cookies for this. You can block it with the{' '}
                <Out href="https://tools.google.com/dlpage/gaoptout">Google Analytics opt-out add-on</Out>.
              </>,
            ],
          },
          {
            heading: 'Services we use',
            text: [
              'The map is drawn with maps from MapTiler, the text uses fonts from Google Fonts, and the site is hosted on Amazon Web Services. Your browser connects to these services directly, so they receive your IP address.',
            ],
          },
          {
            heading: 'Children',
            text: ['This site is not directed at children under 13.'],
          },
          {
            heading: 'Changes',
            text: ['We may update this policy. The date at the top shows the last change.'],
          },
          {
            heading: 'Contact',
            text: [<>For any question about your privacy: {mail}.</>],
          },
        ],
      },
    },
  },

  ar: {
    pageNames: { about: 'من نحن', contact: 'تواصل معنا', privacy: 'الخصوصية' },
    back: 'العودة إلى الخريطة',
    pages: {
      about: {
        title: 'من نحن',
        sections: [
          {
            text: [
              'w3map خريطة مباشرة للحروب والنزاعات الجارية. تجمع في مكان واحد ما يحدث على الأرض: الضربات والأحداث المُبلَّغ عنها، وصفارات الإنذار، ومناطق السيطرة، وآخر الأخبار.',
            ],
          },
          {
            heading: 'ماذا تعرض الخريطة',
            list: [
              'المواقع العسكرية مثل القواعد والمطارات والدفاع الجوي، استنادًا إلى مصادر علنية مفتوحة. المواقع تقريبية.',
              'الضربات والأحداث الأخرى، يضيفها فريقنا بعد التحقق من التقارير.',
              'صفارات الإنذار، تُعرض فور الإعلان عنها في قنوات الإنذار العامة.',
              'الحرائق في البحر التي ترصدها الأقمار الصناعية، من بيانات الحرائق الفضائية المتاحة للعموم.',
              'خطوط الجبهات ومناطق السيطرة، يرسمها فريقنا.',
              'عناوين الأخبار من وسائل إعلام عربية ودولية، مع رابط إلى الخبر الأصلي.',
            ],
          },
          {
            heading: 'مدى دقة المعلومات',
            text: [
              'نراجع التقارير قبل نشرها، لكن المعلومات في أوقات الحرب تتغير بسرعة وقد تكون ناقصة أو خاطئة. رصد الحرائق بالأقمار الصناعية آلي، وقد يشمل سفنًا أو شعلات غاز أو مصادر حرارة أخرى.',
            ],
          },
          {
            heading: 'ليست أداة للسلامة',
            text: ['لا تعتمد على هذه الخريطة في اتخاذ قرارات تخص سلامتك. اتبع دائمًا تعليمات الدفاع المدني والجهات الرسمية.'],
          },
          {
            heading: 'التصحيحات',
            text: [<>لاحظت خطأً أو معلومة ناقصة؟ راسلنا على {mail}.</>],
          },
        ],
      },
      contact: {
        title: 'تواصل معنا',
        showEmail: true,
        sections: [
          {
            text: ['نقرأ كل رسالة. راسلنا بخصوص:'],
            list: ['خطأ على الخريطة أو معلومة ناقصة', 'أسئلة عن الخريطة أو مصادرها', 'طلبات الصحافة والشراكات', 'الإعلانات'],
          },
          {
            text: ['قد يستغرق الرد بضعة أيام. يُرجى عدم إرسال معلومات شخصية حساسة.'],
          },
        ],
      },
      privacy: {
        title: 'سياسة الخصوصية',
        updated: 'آخر تحديث: 4 كانون الأول 2026',
        sections: [
          {
            heading: 'من نحن',
            text: [<>w3map ‏(w3map.net). يمكنك التواصل معنا على {mail}.</>],
          },
          {
            heading: 'ما الذي نجمعه',
            text: [
              'يمكنك استخدام الخريطة دون حساب، ولا نطلب اسمك أو بريدك الإلكتروني. تحتفظ خوادمنا بسجلات تقنية عادية (مثل عنوان IP ونوع المتصفح والصفحات المطلوبة) لأغراض الأمان ولضمان عمل الموقع. نحتفظ بهذه السجلات لفترة محدودة ولا نبيعها.',
            ],
          },
          {
            heading: 'الإعلانات وملفات تعريف الارتباط (الكوكيز)',
            text: [
              'نستخدم Google AdSense لعرض الإعلانات. تستخدم جهات خارجية، من بينها Google، ملفات تعريف الارتباط لعرض إعلانات بناءً على زياراتك السابقة لهذا الموقع أو لمواقع أخرى. ويتيح استخدام Google لملفات تعريف الارتباط الإعلانية لها ولشركائها عرض إعلانات لك بناءً على زياراتك لهذا الموقع و/أو لمواقع أخرى على الإنترنت.',
              <>
                يمكنك إيقاف الإعلانات المخصّصة من <Out href="https://adssettings.google.com">إعدادات الإعلانات في Google</Out>. ويمكنك أيضًا
                إيقاف ملفات تعريف الارتباط لبعض الجهات الخارجية عبر <Out href="https://www.aboutads.info/choices">aboutads.info/choices</Out>.
              </>,
              <>
                تعرّف على <Out href="https://policies.google.com/technologies/partner-sites">كيفية استخدام Google للمعلومات من المواقع التي تستخدم خدماتها</Out>.
              </>,
              'يُطلب من الزوار في المنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا الموافقة قبل عرض الإعلانات المخصّصة.',
            ],
          },
          {
            heading: 'إحصاءات الزوار',
            text: [
              <>
                نستخدم Google Analytics لإحصاء الزيارات ومعرفة الصفحات المستخدمة، مثل بلد الزائر ونوع جهازه. ويستخدم ملفات تعريف الارتباط لهذا
                الغرض. يمكنك منعه عبر <Out href="https://tools.google.com/dlpage/gaoptout">إضافة إيقاف Google Analytics</Out>.
              </>,
            ],
          },
          {
            heading: 'خدمات نستخدمها',
            text: [
              'تُرسم الخريطة باستخدام خرائط MapTiler، وتُعرض النصوص بخطوط Google Fonts، ويُستضاف الموقع على Amazon Web Services. يتصل متصفحك بهذه الخدمات مباشرة، لذا يصل إليها عنوان IP الخاص بك.',
            ],
          },
          {
            heading: 'الأطفال',
            text: ['هذا الموقع غير موجّه للأطفال دون 13 عامًا.'],
          },
          {
            heading: 'التغييرات',
            text: ['قد نحدّث هذه السياسة. يُظهر التاريخ في الأعلى آخر تعديل.'],
          },
          {
            heading: 'تواصل معنا',
            text: [<>لأي سؤال عن خصوصيتك: {mail}.</>],
          },
        ],
      },
    },
  },
}

// The link to a page in a language: English has no ?lang, Arabic adds ?lang=ar
const linkTo = (page: InfoPageName, lang: Lang) => (lang === 'ar' ? `/${page}?lang=ar` : `/${page}`)

export default function InfoPage({ page }: { page: InfoPageName }) {
  const lang: Lang = new URLSearchParams(window.location.search).get('lang') === 'ar' ? 'ar' : 'en'
  const t = TEXT[lang]
  const content = t.pages[page]

  // The browser tab title and the page language (for Google and screen readers)
  useEffect(() => {
    document.title = `${content.title} | w3map`
    document.documentElement.lang = lang
  }, [content.title, lang])

  return (
    <div className="info-page" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <header className="info-head">
        <a className="info-brand" href="/">
          w3map
        </a>
        <a className="info-back" href="/">
          {t.back}
        </a>
        {/* The other language of the same page */}
        <a className="info-lang" href={linkTo(page, lang === 'ar' ? 'en' : 'ar')} lang={lang === 'ar' ? 'en' : 'ar'}>
          {lang === 'ar' ? 'English' : 'عربي'}
        </a>
      </header>

      <nav className="info-nav" aria-label={lang === 'ar' ? 'الصفحات' : 'Pages'}>
        {PAGES.map((p) => (
          <a key={p} href={linkTo(p, lang)} className={p === page ? 'active' : undefined} aria-current={p === page ? 'page' : undefined}>
            {t.pageNames[p]}
          </a>
        ))}
      </nav>

      <main className="info-body">
        <h1>{content.title}</h1>
        {content.updated && <p className="info-updated">{content.updated}</p>}

        {content.showEmail && (
          <a className="info-email" href={`mailto:${EMAIL}`} dir="ltr">
            {EMAIL}
          </a>
        )}

        {content.sections.map((s, i) => (
          <section key={i}>
            {s.heading && <h2>{s.heading}</h2>}
            {s.text?.map((p, j) => <p key={j}>{p}</p>)}
            {s.list && (
              <ul>
                {s.list.map((item, j) => (
                  <li key={j}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </main>
    </div>
  )
}