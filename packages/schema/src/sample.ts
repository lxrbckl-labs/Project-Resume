import { defaultResumeData, type ResumeData } from "./resume.js";

const site = (url = "", label = "") => ({ url, label });

/** Sample content for previews and new resumes: an invented person, not anyone real. */
export function sampleResumeData(): ResumeData {
  const data = defaultResumeData();

  data.basics = {
    name: "Jordan Ellery",
    headline: "Senior Software Engineer",
    email: "jordan.ellery@example.com",
    phone: "+1 (816) 555-0142",
    location: "Kansas City, MO",
    website: site("https://jordanellery.example.com", "jordanellery.example.com"),
    customFields: [],
  };

  data.summary.content =
    "<p>Software engineer with nine years of experience building web platforms and the services behind them. Comfortable across the stack, from TypeScript interfaces to Postgres query plans, and happiest when a slow, fragile system becomes a fast, boring one. Known for clear writing, steady incident handling and mentoring engineers into owners.</p>";

  data.sections.experience.items = [
    {
      id: "exp-harborline",
      hidden: false,
      company: "Harborline Logistics",
      position: "",
      location: "Kansas City, MO",
      period: "2020 – Present",
      website: site(),
      description: "",
      roles: [
        {
          id: "role-harborline-senior",
          position: "Senior Software Engineer",
          period: "2022 – Present",
          description:
            "<ul><li>Led the move of shipment tracking from a nightly batch job to an event-driven pipeline, cutting status delay from hours to under 30 seconds.</li><li>Designed the public tracking API now used by 140 carrier partners, with versioned contracts and a 99.95% availability target.</li><li>Mentored four engineers; two were promoted to senior within 18 months.</li></ul>",
        },
        {
          id: "role-harborline-engineer",
          position: "Software Engineer",
          period: "2020 – 2022",
          description:
            "<ul><li>Rebuilt the dispatcher dashboard in React and TypeScript, halving median page load time.</li><li>Introduced contract tests between six services, which removed a recurring class of release-day failures.</li></ul>",
        },
      ],
    },
    {
      id: "exp-brightwell",
      hidden: false,
      company: "Brightwell Health",
      position: "Software Engineer",
      location: "Remote",
      period: "2017 – 2020",
      website: site(),
      description:
        "<ul><li>Built appointment scheduling services in Node.js and PostgreSQL that handled 2 million bookings a year.</li><li>Cut cloud spend by 31% by right-sizing workloads and moving report generation to queued workers.</li><li>Wrote the on-call runbooks and started the team's incident reviews.</li></ul>",
      roles: [],
    },
    {
      id: "exp-fieldnote",
      hidden: false,
      company: "Fieldnote Studio",
      position: "Junior Web Developer",
      location: "Lawrence, KS",
      period: "2015 – 2017",
      website: site(),
      description:
        "<ul><li>Shipped more than 20 client sites and internal tools for regional non-profits and small businesses.</li><li>Replaced manual FTP uploads with a shared CI deployment pipeline.</li></ul>",
      roles: [],
    },
  ];

  data.sections.projects.items = [
    {
      id: "proj-tidewater",
      hidden: false,
      name: "Tidewater",
      period: "2023",
      website: site("https://github.com/jellery/tidewater", "github.com/jellery/tidewater"),
      description:
        "<p>Open-source library for resumable, back-pressure-aware job queues on PostgreSQL. Used in production by a handful of small teams; 1,200 stars.</p>",
    },
    {
      id: "proj-trailmark",
      hidden: false,
      name: "Trailmark",
      period: "2021",
      website: site(),
      description:
        "<p>Offline-first trail conditions app for a local hiking club, built with React Native.</p>",
    },
  ];

  data.sections.education.items = [
    {
      id: "edu-ku",
      hidden: false,
      school: "University of Kansas",
      degree: "BS",
      area: "Computer Science",
      grade: "",
      location: "",
      period: "2011 – 2015",
      website: site(),
      description: "",
    },
  ];

  data.sections.skills.columns = 1;
  data.sections.skills.items = [
    {
      id: "skill-languages",
      hidden: false,
      name: "Languages",
      proficiency: "",
      level: 0,
      keywords: ["TypeScript", "Go", "Python", "SQL"],
    },
    {
      id: "skill-backend",
      hidden: false,
      name: "Backend",
      proficiency: "",
      level: 0,
      keywords: ["Node.js", "PostgreSQL", "Redis", "Kafka", "gRPC"],
    },
    {
      id: "skill-frontend",
      hidden: false,
      name: "Frontend",
      proficiency: "",
      level: 0,
      keywords: ["React", "Vite", "Tailwind CSS", "Playwright"],
    },
    {
      id: "skill-platform",
      hidden: false,
      name: "Platform",
      proficiency: "",
      level: 0,
      keywords: ["AWS", "Docker", "Terraform", "GitHub Actions"],
    },
  ];

  data.sections.certifications.items = [
    {
      id: "cert-aws",
      hidden: false,
      title: "AWS Certified Solutions Architect – Associate",
      issuer: "Amazon Web Services",
      date: "2023",
      website: site(),
      description: "",
    },
    {
      id: "cert-cka",
      hidden: false,
      title: "Certified Kubernetes Administrator",
      issuer: "Cloud Native Computing Foundation",
      date: "2021",
      website: site(),
      description: "",
    },
  ];

  data.sections.languages.items = [
    { id: "lang-en", hidden: false, language: "English", fluency: "Native", level: 0 },
    { id: "lang-es", hidden: false, language: "Spanish", fluency: "Conversational", level: 0 },
  ];

  data.sections.profiles.items = [
    {
      id: "profile-github",
      hidden: false,
      network: "GitHub",
      username: "jellery",
      website: site("https://github.com/jellery"),
    },
    {
      id: "profile-linkedin",
      hidden: false,
      network: "LinkedIn",
      username: "jordan-ellery",
      website: site("https://www.linkedin.com/in/jordan-ellery"),
    },
  ];

  data.sections.interests.items = [
    { id: "interest-cycling", hidden: false, name: "Gravel cycling", keywords: [] },
    { id: "interest-film", hidden: false, name: "Film photography", keywords: [] },
  ];

  data.sections.volunteer.items = [
    {
      id: "vol-codeclub",
      hidden: false,
      organization: "KC Code Club",
      location: "",
      period: "2019 – Present",
      website: site(),
      description: "<p>Teach a weekly introductory programming class for high-school students.</p>",
    },
  ];

  data.metadata.template = "azurill";
  data.metadata.layout = {
    sidebarWidth: 32,
    pages: [
      {
        fullWidth: false,
        main: ["summary", "experience", "projects"],
        sidebar: [
          "profiles",
          "skills",
          "education",
          "certifications",
          "languages",
          "volunteer",
          "interests",
        ],
      },
    ],
  };
  data.metadata.page = {
    format: "letter",
    marginX: 26,
    marginY: 16,
    gapX: 8,
    gapY: 5,
    hideIcons: false,
    hideLinkUnderline: false,
  };
  data.metadata.colors = {
    primary: "rgba(13, 116, 122, 1)",
    text: "rgba(17, 24, 39, 1)",
    background: "rgba(255, 255, 255, 1)",
  };
  data.metadata.level = "circle";
  data.metadata.typography = {
    body: { fontFamily: "Inter", fontSize: 9, lineHeight: 1.5 },
    heading: { fontFamily: "Inter", fontSize: 12, lineHeight: 1.5 },
  };

  return data;
}
