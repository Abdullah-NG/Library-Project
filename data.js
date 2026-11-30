// Sample data shaped like the class diagram.
// Book: title, author, ISBN, category
// BookCopy: status ("Available" | "Borrowed"), shelfLocation
// Replace BOOKS with a fetch() to your backend when it is ready.
const BOOKS = [
  { title: "Systems Analysis and Design", author: "Kendall & Kendall", isbn: "9780134552330", category: "Systems Analysis",
    cover: "var(--color-yellow)", copies: [{ status: "Available", shelf: "A-12" }, { status: "Borrowed", shelf: "A-12" }] },
  { title: "UML Distilled", author: "Martin Fowler", isbn: "9780321193681", category: "Systems Analysis",
    cover: "var(--color-lilac)", copies: [{ status: "Available", shelf: "A-14" }] },
  { title: "Database System Concepts", author: "Silberschatz, Korth", isbn: "9780078022159", category: "Databases",
    cover: "var(--color-blue-soft)", copies: [{ status: "Borrowed", shelf: "B-03" }] },
  { title: "Fundamentals of Database Systems", author: "Elmasri & Navathe", isbn: "9780133970777", category: "Databases",
    cover: "var(--color-light-blue)", copies: [{ status: "Available", shelf: "B-05" }, { status: "Available", shelf: "B-05" }] },
  { title: "Clean Code", author: "Robert C. Martin", isbn: "9780132350884", category: "Programming",
    cover: "var(--color-peach-light)", copies: [{ status: "Available", shelf: "C-07" }] },
  { title: "Introduction to Algorithms", author: "Cormen et al.", isbn: "9780262046305", category: "Programming",
    cover: "var(--color-light-green)", copies: [{ status: "Borrowed", shelf: "C-09" }, { status: "Borrowed", shelf: "C-09" }] }
];

const DIAGRAMS = [
  { id: "use-case", label: "Use case", src: "assets/diagrams/use-case.jpg",
    caption: "Use case diagram: what a library member and a librarian can do." },
  { id: "class", label: "Class", src: "assets/diagrams/class-diagram.jpg",
    caption: "Class diagram: Person, Member, Librarian, Loan, Fine, Book, BookCopy." },
  { id: "borrow", label: "Borrowing activity", src: "assets/diagrams/borrowing-activity.jpg",
    caption: "Borrowing activity diagram across member, librarian, and system." },
  { id: "return", label: "Returning activity", src: "assets/diagrams/returning-activity.jpg",
    caption: "Returning activity diagram, including the overdue fine branch." },
  { id: "sequence", label: "Sequence", src: "assets/diagrams/sequence.png",
    caption: "Sequence diagram for borrow and return." }
];
