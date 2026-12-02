import { Button } from '../ui/button/button.tsx';
import { Text } from '../ui/text/text.tsx';

// The specimen screen the behavior tests open. It renders to uih-specimen.html.
// Every size and variant shows once, then one md/primary button for each state.
export function SpecimenScreen() {
  return (
    <main id="specimen">
      <Text as="h1" role="title">버튼 견본</Text>
      <Text as="h2" role="head">크기와 변형</Text>
      <div className="actions">
        <Button id="button-md-primary" size="md" variant="primary">저장</Button>
        <Button id="button-md-secondary" size="md" variant="secondary">취소</Button>
        <Button id="button-lg-primary" size="lg" variant="primary">새 문서</Button>
        <Button id="button-lg-secondary" size="lg" variant="secondary">가져오기</Button>
      </div>
      <Text as="h2" role="head">상태</Text>
      <div className="actions">
        <Button id="button-native-disabled" size="md" variant="primary" disabled>저장</Button>
        <Button id="button-focusable-disabled" size="md" variant="primary" disabled focusableWhenDisabled>저장</Button>
        <Button id="button-non-native" size="md" variant="primary" nativeElement={false}>저장</Button>
      </div>
    </main>
  );
}
