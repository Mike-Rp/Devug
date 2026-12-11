import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function MarkdownContent({ text }: { text: string }) {
  return (
    <div className="task-markdown">
      <ReactMarkdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ node: _, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
          img: () => null,
          input: ({ node: _, ...props }) => <input {...props} disabled />,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
