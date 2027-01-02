from itertools import groupby
from uuid import uuid4

from django import forms
from unfold.widgets import (
    UnfoldAdminDecimalFieldWidget,
    UnfoldAdminSelect2MultipleWidget,
    UnfoldAdminSelectWidget,
    UnfoldAdminTextareaWidget,
    UnfoldAdminTextInputWidget,
    UnfoldBooleanWidget,
)

from weather.regions import REGIONS

from . import actions
from .models import Notification, Source
from .wording import TEMPLATES, blanks_left


def region_choices():
    listed = [region for region in REGIONS.values() if region.listed]
    choices = []
    for province, regions in groupby(listed, lambda region: region.province):
        items = [(region.id, f"{province} {region.name}") for region in regions]
        choices.append((province, [(f"all:{province}", f"{province} 전체"), *items]))
    return choices


def template_choices():
    groups = [
        (label, [(key, t.label) for key, t in TEMPLATES.items() if t.source == source])
        for source, label in [*Source.choices, ("", "모든 종류")]
    ]
    return [("", "템플릿을 고르세요"), *groups, ("free", "직접 쓰기")]


class ManualForm(forms.Form):
    template = forms.ChoiceField(
        label="템플릿",
        choices=template_choices,
        widget=UnfoldAdminSelectWidget,
        help_text="고르면 제목과 내용이 채워집니다. [ ] 안을 실제 내용으로 바꾸세요.",
    )
    source = forms.ChoiceField(
        label="종류",
        choices=Source.choices,
        widget=UnfoldAdminSelectWidget,
        help_text="앱에서 이 종류의 알림을 켠 휴대폰에만 보냅니다.",
    )
    title = forms.CharField(label="제목", max_length=50, widget=UnfoldAdminTextInputWidget)
    body = forms.CharField(
        label="내용", max_length=300, widget=UnfoldAdminTextareaWidget(attrs={"rows": 3})
    )
    action = forms.ChoiceField(
        label="특보별 행동요령",
        required=False,
        choices=lambda: [("", "고르세요"), *actions.choices()],
        widget=UnfoldAdminSelectWidget,
        help_text="기상특보일 때 고르면 내용의 [행동요령] 자리에 들어갑니다.",
    )
    alarm = forms.BooleanField(
        label="경보음으로 보내기",
        required=False,
        initial=True,
        widget=UnfoldBooleanWidget,
        help_text="끄면 일반 알림 소리로 보내고, 방해 금지 모드에서는 보이지 않습니다.",
    )
    nationwide = forms.BooleanField(
        label="전국에 보내기", required=False, widget=UnfoldBooleanWidget
    )
    regions = forms.MultipleChoiceField(
        label="지역",
        required=False,
        choices=region_choices,
        widget=UnfoldAdminSelect2MultipleWidget,
        help_text="전국에 보내지 않을 때 고릅니다.",
    )
    magnitude = forms.FloatField(
        label="지진 규모",
        required=False,
        min_value=0,
        max_value=10,
        widget=UnfoldAdminDecimalFieldWidget(attrs={"step": "0.1"}),
        help_text="지진일 때만 씁니다. 앱에서 이 규모 이하를 고른 휴대폰에 보냅니다.",
    )
    # 보내기를 두 번 눌러도 한 번만 보내게 한다.
    key = forms.UUIDField(initial=uuid4, widget=forms.HiddenInput)

    def clean_title(self):
        return self._without_blanks("title")

    def clean_body(self):
        return self._without_blanks("body")

    def _without_blanks(self, name):
        text = self.cleaned_data[name]
        if left := blanks_left(text):
            raise forms.ValidationError(f"빈칸을 채우세요: {', '.join(left)}")
        return text

    def clean(self):
        data = super().clean()
        template = TEMPLATES.get(data.get("template"))
        if template and template.source and data.get("source") not in (None, template.source):
            self.add_error("source", f"'{template.label}' 템플릿과 종류가 다릅니다.")
        if "regions" in data and data.get("nationwide") == bool(data["regions"]):
            self.add_error(
                "regions", "전국에 보내기를 켜거나 지역을 고르세요. 둘 중 하나만 됩니다."
            )
        is_earthquake = data.get("source") == Source.EARTHQUAKES
        # 규모를 아직 모르는 지진은 고른 규모와 관계없이 모두에게 보낸다.
        unknown = data.get("template") == "earthquake_unknown"
        if is_earthquake and not unknown and "magnitude" in data and data["magnitude"] is None:
            self.add_error("magnitude", "지진의 규모를 넣으세요.")
        if not is_earthquake or unknown:
            data["magnitude"] = None
        return data

    def build(self, trigger, user):
        data = self.cleaned_data
        key = uuid4() if trigger == Notification.Trigger.TEST else data["key"]
        notification = Notification(
            trigger=trigger,
            created_by=user,
            event=f"{trigger}:{key}",
            regions=_expand(data["regions"]),
            **{
                name: data[name]
                for name in ("source", "title", "body", "alarm", "nationwide", "magnitude")
            },
        )
        notification.recipients = notification.devices().count()
        return notification


def _expand(chosen):
    """'전체'를 시군구로 풀고, 목록에서 숨긴 같은 이름의 지역도 넣는다."""
    names = {(REGIONS[id].province, REGIONS[id].name) for id in chosen if id in REGIONS}
    return sorted(
        region.id
        for region in REGIONS.values()
        if (region.province, region.name) in names or f"all:{region.province}" in chosen
    )
