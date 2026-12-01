import SectionHeading from "../ui/SectionHeading";
import BlogCard from "../ui/BlogCard";
import Button from "../ui/Button";
import usePublicPosts from "../../services/usePublicPosts";
import "./NewsBlog.css";

export default function NewsBlog() {
  const featured = usePublicPosts().posts.slice(0, 3);
  if (featured.length === 0) return null;   // chưa có bài đã đăng hoặc không tải được: ẩn khối Tin tức

  return (
    <section className="news-blog">
      <div className="container">
        <div className="news-blog__head">
          <SectionHeading kicker="Tin tức" title="Tin tức & Blogs" />
          <Button to="/blog" variant="outline">
            Xem thêm
          </Button>
        </div>

        <div className="news-blog__grid">
          {featured.map((post) => (
            <BlogCard post={post} key={post.post_id} />
          ))}
        </div>
      </div>
    </section>
  );
}
