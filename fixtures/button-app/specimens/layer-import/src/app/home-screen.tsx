import '../ui/button/button-appearance.css';
import { Button } from '../ui/button/button.tsx';
import { Text } from '../ui/text/text.tsx';

// The app screen the render check opens. It renders to index.html.
export function HomeScreen() {
  return (
    <main id="screen">
      <Text as="h1" role="title">문서 목록</Text>
      <Text as="p" role="head">최근에 고친 문서</Text>
      <div className="actions">
        <Button size="md" variant="primary">저장</Button>
        <Button size="md" variant="secondary">취소</Button>
      </div>
      <div className="actions">
        <Button size="lg" variant="primary">새 문서</Button>
        <Button size="lg" variant="secondary">가져오기</Button>
      </div>
    </main>
  );
}
