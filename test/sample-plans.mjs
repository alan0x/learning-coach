// Fixed one-recipe lesson plans, one per registered capability, shared by the
// lesson-plan tests and the request-hash golden check.

export function reusable(section, item, part) {
  return {
    source: "reusable",
    section,
    item,
    ...(part ? { part } : {}),
  };
}

export function localBoardItem(moment, item) {
  return { source: "local_board_item", moment, item };
}

export function staticFunctionTokens(expression) {
  if (expression === "x^2") {
    return [
      { kind: "input" },
      { kind: "literal", literal_mantissa: 2_000_000, literal_scale: 6 },
      { kind: "operator", operator: "power" },
    ];
  }
  if (expression === "ln(x)") {
    return [{ kind: "input" }, { kind: "function", name: "ln" }];
  }
  throw new Error(`test fixture needs explicit model tokens for '${expression}'`);
}

export function makeSamplePlanModelCompatible(plan) {
  for (const section of plan.sections) {
    for (const moment of section.moments) {
      for (const action of moment.actions) {
        if (action.action !== "create" || action.kind !== "text") continue;
        action.kind = "note";
        action.content = { title: "补充说明", items: [action.content.text] };
      }
    }
  }
  return plan;
}

export function samplePlan(capability) {
  const plan = samplePlanOf(capability);
  return capability === "place_value_times_ten" ? asTimesTenSample(plan) : capability === "place_value_trade" ? asTradeSample(plan)
    : capability === "make_ten" ? asMakeTenSample(plan) : capability === "place_value_compare" ? asCompareSample(plan)
    : capability === "figure" ? asFigureSample(plan) : capability === "right_triangle_leg" ? asRightTriangleLegSample(plan)
    : capability === "point_mirror_in_axis" ? asPointMirrorSample(plan) : plan;
}

/** Sets a sample's lesson numbers, its animation's end and its slider task's value (the generic ones fit neither). */
function withNumbers(plan, numbers, { animateTo, target, prompt }) {
  plan.numbers = numbers;
  const actions = plan.sections[0].moments[0].actions;
  actions.find((action) => action.action === "animate").end_value = animateTo;
  Object.assign(plan.sections[0].student_activities[0], { value: target, prompt });
  return plan;
}

/**
 * The right triangle with one leg on a lesson number (owner, 2026-12-03; adopted 2026-12-04): hypotenuse 5 m, the known
 * leg 3 m on the slider (1 to 4 m, below the hypotenuse), the other leg following; as test/figure-implementations does.
 */
function asRightTriangleLegSample(plan) {
  plan.sections[0].moments[0].actions[0].content.parameters = { leg: 3, hypotenuse: 5, length_unit: "m", corner_label: "C", leg_end_label: "A", other_end_label: "B" };
  return withNumbers(plan, [{ initial: 3, min: 1, max: 4, label: "known leg", unit: "m", student_control: { kind: "slider", step: 0.05 } }],
    { animateTo: 4, target: 4, prompt: "Move the known leg to 4 m." });
}

/**
 * A point and its mirror image in the y axis (owner, 2026-12-03; adopted 2026-12-04): the point (3, 2), its x and y on
 * the lesson's two numbers; as test/figure-implementations does.
 */
function asPointMirrorSample(plan) {
  plan.sections[0].moments[0].actions[0].content.parameters = { point_x: 3, point_y: 2, mirror_axis: "y", point_label: "B", image_label: "A" };
  return withNumbers(plan, [
    { initial: 3, min: 1, max: 6, label: "x", student_control: { kind: "slider", step: 0.05 } },
    { initial: 2, min: 0, max: 4, label: "y" },
  ], { animateTo: 5, target: 5, prompt: "Move the point's x to 5." });
}

/**
 * The figure (OLL decision 0030) draws what the model writes in `parameters.figure`: the sample is a triangle whose top
 * corner's x is the lesson's one number, so the sample's animation and its slider task move the figure.
 */
function asFigureSample(plan) {
  plan.sections[0].moments[0].actions[0].content.parameters = {
    figure: {
      frame: "plain",
      points: [{ name: "A", x: "-2", y: "0" }, { name: "B", x: "2", y: "0" }, { name: "C", x: "n1", y: "3" }],
      polygons: [{ corners: ["A", "B", "C"] }],
    },
  };
  return plan;
}

/**
 * The place-value trade card (OLL decision 0026; owner, 2026-11-28: explicit inputs) takes no lesson numbers: the sample
 * states its question (3,486 + 2,739), plays every column by a target on the card and practises 4,658 + 1,573.
 */
function asTradeSample(plan) {
  delete plan.numbers;
  const first = plan.sections[0];
  const moment = first.moments[0];
  moment.actions = moment.actions.flatMap((action) => {
    if (action.action === "create") return [{ ...action, content: { capability: "place_value_trade", parameters: { place_value_trade_question: { operation: "add", first_number: 3486, second_number: 2739 } } } }];
    if (action.action === "animate") return [{ action: "card_move", card: { section: 1, item: 1 }, to: "all_columns", timing: "during_speech" }];
    return [action];
  });
  first.student_activities = [{
    kind: "card_practice", card: { section: 1, item: 1 }, first_number: 4658, second_number: 1573,
    prompt: "After class, add 4,658 + 1,573 on the card.", hints: ["Start with any column."],
  }];
  return plan;
}

/**
 * The make-ten card (OLL decision 0027; owner, 2026-11-28: explicit inputs) takes no lesson numbers: the sample states
 * its question (8 + 6), moves the card by a target on it (the ten made) and practises 7 + 5.
 */
function asMakeTenSample(plan) {
  delete plan.numbers;
  const first = plan.sections[0];
  const moment = first.moments[0];
  moment.actions = moment.actions.flatMap((action) => {
    if (action.action === "create") return [{ ...action, content: { capability: "make_ten", parameters: { make_ten_question: { first_addend: 8, second_addend: 6 } } } }];
    if (action.action === "animate") return [{ action: "card_move", card: { section: 1, item: 1 }, to: "ten_made", timing: "during_speech" }];
    return [action];
  });
  first.student_activities = [{
    kind: "card_practice", card: { section: 1, item: 1 }, first_addend: 7, second_addend: 5,
    prompt: "After class, make a ten with 7 + 5 on the card.", hints: ["Watch the frames."],
  }];
  return plan;
}

/**
 * The compare card (OLL decision 0029; owner, 2026-11-28: explicit inputs) takes no lesson numbers: the sample states its
 * question (4,530 and 4,503 as written), moves the card by a target on it (to the sign) and practises 6,281 and 6,218.
 */
function asCompareSample(plan) {
  delete plan.numbers;
  const first = plan.sections[0];
  const moment = first.moments[0];
  moment.actions = moment.actions.flatMap((action) => {
    if (action.action === "create") return [{ ...action, content: { capability: "place_value_compare", parameters: { place_value_compare_question: { first: "4530", second: "4503" } } } }];
    if (action.action === "animate") return [{ action: "card_move", card: { section: 1, item: 1 }, to: "to_sign", timing: "during_speech" }];
    return [action];
  });
  first.student_activities = [{
    kind: "card_practice", card: { section: 1, item: 1 }, first: "6281", second: "6218",
    prompt: "After class, compare 6281 and 6218 on the card.", hints: ["Start at the left."],
  }];
  return plan;
}

/**
 * The times-ten card (OLL decision 0028; owner, 2026-11-28: explicit inputs) takes no lesson numbers: the sample states
 * its question (3 tenths counted in thousandths), moves the card by a target on it (to the unit asked) and practises
 * 5 ones (in hundredths, the card's own kind).
 */
function asTimesTenSample(plan) {
  delete plan.numbers;
  const first = plan.sections[0];
  const moment = first.moments[0];
  moment.actions = moment.actions.flatMap((action) => {
    if (action.action === "create") return [{ ...action, content: { capability: "place_value_times_ten", parameters: { times_ten_question: { kind: "count", amount: 3, unit: "tenths", asked_unit: "thousandths" } } } }];
    if (action.action === "animate") return [{ action: "card_move", card: { section: 1, item: 1 }, to: "unit_asked", timing: "during_speech" }];
    return [action];
  });
  first.student_activities = [{
    kind: "card_practice", card: { section: 1, item: 1 }, amount: 5, unit: "ones",
    prompt: "After class, count 5 ones in hundredths on the card.", hints: ["Watch the numeric value."],
  }];
  return plan;
}

function samplePlanOf(capability) {
  // solid_3d takes no outline numbers: it makes its own cut or unfold slider (OLL decision 0019).
  const numberCount = capability === "process_diagram" || capability === "solid_3d"
    ? 0
    : capability === "rectangle_unit_square_array" || capability === "number_line_compare" || capability === "base_ten_trade" || capability === "place_value_chart"
      ? 2
      : capability === "number_line_steps"
        ? 3
        : capability === "place_value_trade" || capability === "place_value_times_ten" || capability === "place_value_compare"
          ? 5
          : capability === "make_ten"
            ? 6
            : capability === "point_mirror_in_axis"
              ? 2
              : 1;
  // The number line's question types (decisions 0013 and 0016): the parameters each one needs.
  const numberLineParameters = { number_line_solution: { relation: "x>a" }, number_line_rounding: { place: "tens" } }[capability];
  const hasNumber = numberCount > 0;
  const is3d = capability === "solid_3d"
    || capability === "function_surface_with_section"
    || capability === "implicit_surface_with_section";
  const firstMomentActions = [
    {
      action: "create",
      kind: "visual",
      role: "main_visual",
      content: {
        capability,
        parameters: capability === "function_plot"
          ? { expression: "x^2", sample_x_numbers: [1] }
          : capability === "implicit_surface_with_section"
            ? { expression: "x^2+y^2+z^2", level: 1, section_axis: "z" }
          : capability === "solid_3d"
            ? { solids: [{ shape: "cylinder", radius: 2, height: 5 }], show: ["volume"], interaction: "cut" }
            : capability === "place_value_chart"
            ? { given: "name" }
            : capability === "place_value_trade"
            ? { operation: "add" }
            : numberLineParameters ?? {},
        ...(hasNumber ? { numbers: Array.from({ length: numberCount }, (_unused, index) => index + 1) } : {}),
      },
      placement: { relation: "new_region" },
      reusable_item: 1,
    },
    {
      action: "focus",
      references: [localBoardItem(1, 1)],
      intent: "show the main visual",
      timing: "after_speech",
    },
  ];
  if (hasNumber) {
    firstMomentActions.push({
      action: "animate",
      // The trade card's demonstration moves its fifth number, columns finished (OLL decision 0026).
      number: capability === "place_value_trade" || capability === "make_ten" || capability === "place_value_times_ten" || capability === "place_value_compare" ? 5 : 1,
      end_value: capability === "place_value_trade" || capability === "place_value_compare" ? 4 : capability === "make_ten" ? 10 : capability === "place_value_times_ten" ? 0.001 : capability === "base_ten_trade" ? 4 : capability === "place_value_chart" ? 4050 : capability === "circle_polygon_bounds" ? 96 : capability === "rectangle_unit_square_array" ? 6 : capability === "number_line_rounding" ? 43 : capability === "number_line_steps" ? 7 : 0.75,
      easing: "linear",
      duration_intent: "brief",
      timing: "during_speech",
    });
  }

  return {
    version: "0.1",
    title: `Fixed sample: ${capability}`,
    goals: ["Explain the visual relation", "Let the learner inspect it"],
    ...(hasNumber ? {
      numbers: Array.from({ length: numberCount }, (_unused, index) => capability === "circle_polygon_bounds"
        ? { initial: 6, min: 6, max: 96, label: "多边形边数", unit: "边", student_control: {kind:"slider",step:1} }
        : capability === "number_line_rounding"
        ? { initial: 47, min: 40, max: 50, label: "要取整的数", student_control: { kind: "slider", step: 1 } }
        : capability === "number_line_steps"
        ? [
            { initial: 8, min: 5, max: 9, label: "start", student_control: { kind: "slider", step: 1 } },
            { initial: 2, min: 1, max: 3, label: "first move" },
            { initial: 3, min: 1, max: 4, label: "second move" },
          ][index]
        : capability === "base_ten_trade"
        // The trading mat (OLL decision 0023): 14 loose ones and 2 tens; the ones are traded down to 4.
        ? { initial: index === 0 ? 14 : 2, min: 0, max: 20, label: index === 0 ? "loose ones" : "tens" }
        : capability === "place_value_chart"
        // The place-value chart (OLL decision 0025): 4,050 built from its name, all at once (the value on the
        // chart goes from 0 to 4,050); the learner builds 3,207.
        ? { initial: index === 0 ? 4050 : 3207, min: 0, max: index === 0 ? 4050 : 3207, label: index === 0 ? "the number" : "practice number" }
        : capability === "place_value_trade"
        // The place-value trade card (OLL decision 0026): 3,486 + 2,739, every column demonstrated (columns
        // finished 0 to 4); the learner adds 4,658 + 1,573.
        ? [3486, 2739, 4658, 1573, 0].map((initial, position) => ({ initial, min: 0, max: position === 4 ? 4 : initial, label: ["first number", "second number", "practice first", "practice second", "columns finished"][position] }))[index]
        : capability === "make_ten"
        // The make-ten card (OLL decision 0027): 8 + 6, the 8's frame filled to ten; the learner makes ten with
        // 7 + 5. The count in the bigger frame starts at 8 and the count moved at 0 (the program's own numbers).
        ? [8, 6, 7, 5, 8, 0].map((initial, position) => ({ initial, min: 0, max: position === 4 ? 10 : position === 5 ? 4 : initial, label: ["first number", "second number", "practice first", "practice second", "in the bigger frame", "moved"][position] }))[index]
        : capability === "place_value_times_ten"
        // The times-ten card (OLL decision 0028): 3 tenths counted in thousandths ("counted in" 0.1 -> 0.001); the
        // learner counts 5 in hundredths. Counted in starts at 0.1 (the program's own number).
        ? [0.3, 0.001, 5, 0.01, 0.1].map((initial, position) => ({ initial, min: 0, max: initial, label: ["the amount", "counted in", "practice amount", "practice unit", "counted in now"][position] }))[index]
        : capability === "place_value_compare"
        // The compare card (OLL decision 0029): 4,530 and 4,503, compared to the sign (the tens decide: 0 to 4); the
        // learner compares 6,281 and 6,218. Compared starts at 0 (the program's own number).
        ? [4530, 4503, 6281, 6218, 0].map((initial, position) => ({ initial, min: 0, max: position === 4 ? 8 : initial, label: ["first number", "second number", "practice first", "practice second", "places compared"][position] }))[index]
        : capability === "number_line_compare"
        ? { initial: index === 0 ? 0.5 : 0.25, min: 0, max: 1, label: index === 0 ? "first" : "second", student_control: { kind: "slider", step: 0.05 } }
        : capability === "rectangle_unit_square_array"
        ? {
            initial: index === 0 ? 5 : 3,
            min: 1,
            max: index === 0 ? 10 : 8,
            label: index === 0 ? "columns / length" : "rows / width",
            student_control: { kind: "slider", step: 0.25 },
          }
        : {
            initial: capability === "coordinate_circle" ? 1 : 0,
            min: capability === "coordinate_circle" ? 0.25 : capability === "geometric_rearrangement" ? 0 : -1,
            max: capability === "coordinate_circle" ? 3 : 1,
            label: index === 0 ? "main value" : `value ${index + 1}`,
            student_control: { kind: "slider", step: 0.05 },
          }),
    } : {}),
    sections: [
      {
        purpose: "Create the reusable visual",
        reusable_items: [{
          kind: "board_item",
          board_kind: "visual",
          capability,
        }],
        moments: [{
          narration: `Here is the ${capability} visual.`,
          delivery: "patient",
          actions: firstMomentActions,
        }],
        ...(is3d ? {
          student_activities: [{
            kind: "scene3d_view",
            reference: reusable(1, 1),
            prompt: "Rotate the scene to the requested view.",
            controls: ["orbit", "zoom", "reset"],
            match: "view_direction",
            yaw: 0,
            pitch: 0,
            zoom: 1,
            angular_tolerance: 0.15,
            zoom_tolerance: 0.2,
            hints: ["Use orbit first."],
          }],
        } : hasNumber ? {
          student_activities: [{
            kind: "number_target",
            prompt: "Move the main value to one half.",
            number_controls: [{ number: capability === "place_value_trade" || capability === "make_ten" || capability === "place_value_times_ten" || capability === "place_value_compare" ? 5 : 1, controls: ["slider"] }],
            value: capability === "place_value_trade" || capability === "place_value_compare" ? 4 : capability === "make_ten" ? 10 : capability === "place_value_times_ten" ? 0.001 : capability === "place_value_chart" ? 3207 : capability === "circle_polygon_bounds" ? 96 : capability === "number_line_rounding" ? 45 : capability === "number_line_steps" ? 6 : 0.5,
            tolerance: 0.02,
            hints: ["Watch the numeric value."],
          }],
        } : {}),
      },
      {
        purpose: "Return to the old visual and add an explanation",
        moments: [{
          narration: "Now return to the visual created in the previous section.",
          actions: [
            {
              action: "point_at",
              reference: reusable(1, 1, { kind: "capability", role: "whole" }),
            },
            {
              action: "create",
              kind: "text",
              role: "follow_up_explanation",
              content: { text: "This text is placed beside the old visual." },
              placement: {
                relation: "right_of",
                reference: reusable(1, 1),
                gap: "normal",
              },
            },
            {
              action: "focus",
              references: [reusable(1, 1), localBoardItem(1, 1)],
              intent: "keep the old visual and new explanation visible",
            },
          ],
        }],
      },
    ],
    close: {
      summary: "Review the main visual.",
      focus: [reusable(1, 1)],
    },
  };
}

/**
 * The chart's value after each place of a number is done, highest place first, as the guidance asks: building,
 * the value on the chart (60408 -> [60000, 60400, 60408]); pulling apart, what is still on it ([408, 8, 0]).
 */
export function placeValueSteps(number, build = true) {
  const thousandths = Math.round(number * 1000);
  const parts = String(thousandths).split("").map((digit, index, all) => Number(digit) * 10 ** (all.length - 1 - index)).filter(Boolean);
  const sum = (list) => Number((list.reduce((total, part) => total + part, 0) / 1000).toFixed(3));
  return parts.map((_part, index) => (build ? sum(parts.slice(0, index + 1)) : sum(parts.slice(index + 1))));
}

/**
 * A lesson on the place-value chart (OLL decision 0025), as the model writes one: the question's number and a
 * practice number as lesson numbers, what the card gives, the demonstration as targets on the number (what is
 * the value on the chart, built up from 0 or still on it as it is pulled apart, `steps`, one moment each: by default
 * a place at a time), the practice as a number target, and
 * (to build) a typed question after it. Compiled through the real pipeline by the tests.
 */
export function placeValuePlan({ number, practice, given, steps = placeValueSteps(number, given !== "numeral"), prompt, hints = ["Say each place's value as you go."], typed = given !== "numeral" }) {
  const plan = samplePlan("place_value_chart");
  plan.numbers = [
    { initial: number, min: 0, max: number, label: "the number" },
    ...(practice !== undefined ? [{ initial: practice, min: 0, max: practice, label: "practice number" }] : []),
  ];
  const first = plan.sections[0].moments[0];
  first.actions = first.actions.filter((action) => action.action !== "animate");
  first.actions[0].content = { capability: "place_value_chart", parameters: { given }, numbers: practice !== undefined ? [1, 2] : [1] };
  plan.sections[0].moments.push(...steps.map((left, index) => ({
    narration: `Step ${index + 1}.`,
    actions: [{ action: "animate", number: 1, end_value: left, duration_intent: "brief", timing: "during_speech" }],
  })));
  plan.sections[0].student_activities = [{
    kind: "number_target",
    prompt: prompt ?? (given === "numeral" ? "Your turn: pull the number on the chart apart." : "Your turn: build the number the card gives."),
    number_controls: [{ number: 1, controls: ["slider"] }],
    value: practice ?? number, tolerance: 0.5, hints,
  }];
  if (typed) {
    plan.sections[1].student_activities = [{
      kind: "numeric_answer", prompt: "What number did you build?", answer: String(practice ?? number), check: String(practice ?? number),
      reference: reusable(1, 1), hints: ["Read the chart from the left."],
    }];
  }
  return plan;
}

/**
 * A place-value trade lesson (OLL decision 0026; owner, 2026-11-28: explicit inputs) as a model writes it: the stated
 * question (the operation and the pair, in the question's order), the demonstration as targets on the card in moments
 * of their own (every column, one at a time, by default), and the practice on the card (another pair) when given.
 * `question: null` states none (the bootstrap's own gap). `typed` adds a model's typed question in section 2, placed
 * by the card.
 */
export function placeValueTradePlan({ operation, numbers, practice, moves, prompt, hints = ["Start with any column."], praise, typed = false, question }) {
  const plan = samplePlan("place_value_trade");
  const first = plan.sections[0].moments[0];
  first.actions = first.actions.filter((action) => action.action !== "card_move");
  const stated = question === undefined ? { operation, first_number: numbers[0], second_number: numbers[1] } : question;
  first.actions[0].content = { capability: "place_value_trade", parameters: stated === null ? {} : { place_value_trade_question: stated } };
  const steps = moves ?? Array.from({ length: placeValueTradeColumnCount(operation, numbers) }, () => "next_column");
  plan.sections[0].moments.push(...steps.map((to, index) => ({
    narration: `Step ${index + 1}.`,
    actions: [{ action: "card_move", card: { section: 1, item: 1 }, to, timing: "during_speech" }],
  })));
  if (practice) {
    plan.sections[0].student_activities = [{
      kind: "card_practice", card: { section: 1, item: 1 }, first_number: practice[0], second_number: practice[1],
      prompt: prompt ?? (operation === "add" ? "Your turn: add the new pair on the chart." : "Your turn: subtract the new pair on the chart."), hints,
      ...(praise ? { success_message: praise } : {}),
    }];
  } else delete plan.sections[0].student_activities;
  if (typed) {
    const answer = String(Number((operation === "add" ? numbers[0] + numbers[1] : numbers[0] - numbers[1]).toFixed(2)));
    plan.sections[1].student_activities = [{
      kind: "numeric_answer", prompt: `What is ${numbers[0]} ${operation === "add" ? "+" : "-"} ${numbers[1]}?`, answer, check: answer,
      reference: reusable(1, 1), hints: ["Read the answer row."],
    }];
  }
  return plan;
}

/**
 * A make-ten lesson (OLL decision 0027) as a model writes it (owner, 2026-11-28: explicit inputs): the question's pair as
 * the question writes it (`numbers`, stated in `make_ten_question`), the demonstration as targets on the card in moments
 * of their own (`moves`: the ten made by default), and the practice, when there is one, as another pair on the card.
 * `typed` adds a model's typed question in section 2, placed by the card.
 */
export function makeTenPlan({ numbers, practice, moves = ["ten_made"], prompt, hints = ["How many more does the bigger number need to make ten?"], praise, typed = false }) {
  const plan = samplePlan("make_ten");
  const first = plan.sections[0].moments[0];
  first.actions = first.actions.filter((action) => action.action !== "card_move");
  first.actions[0].content = { capability: "make_ten", parameters: numbers === undefined ? {} : { make_ten_question: { first_addend: numbers[0], second_addend: numbers[1] } } };
  plan.sections[0].moments.push(...moves.map((to, index) => ({
    narration: `Step ${index + 1}.`,
    actions: [{ action: "card_move", card: { section: 1, item: 1 }, to, timing: "during_speech" }],
  })));
  if (practice) {
    plan.sections[0].student_activities = [{
      kind: "card_practice", card: { section: 1, item: 1 }, first_addend: practice[0], second_addend: practice[1],
      prompt: prompt ?? "Your turn: make a ten with the new pair.", hints,
      ...(praise ? { success_message: praise } : {}),
    }];
  } else {
    delete plan.sections[0].student_activities;
  }
  if (typed) {
    plan.sections[1].student_activities = [{
      kind: "numeric_answer", prompt: `What is ${numbers[0]} + ${numbers[1]}?`, answer: String(numbers[0] + numbers[1]), check: String(numbers[0] + numbers[1]),
      reference: reusable(1, 1), hints: ["Ten and the ones left."],
    }];
  }
  return plan;
}

/**
 * A compare lesson (OLL decision 0029) as a model writes it (owner, 2026-11-28: explicit inputs): the question's pair as
 * written ("0.7", "0.70"; `numbers`), the demonstration as targets on the card in moments of their own (`moves`: to the
 * sign by default), and the practice, when there is one, as its own pair on the card (`practice`). `question` replaces
 * the stated question as a whole (a malformed one, or none: `null`). `typed` adds a model's typed question in section 2.
 */
export function comparePlan({ numbers, practice, moves = ["to_sign"], question, prompt, hints = ["Start at the left."], praise, typed }) {
  const plan = samplePlan("place_value_compare");
  const first = plan.sections[0].moments[0];
  first.actions = first.actions.filter((action) => action.action !== "card_move");
  const stated = question === undefined ? { first: numbers[0], second: numbers[1] } : question;
  first.actions[0].content = { capability: "place_value_compare", parameters: stated === null ? {} : { place_value_compare_question: stated } };
  plan.sections[0].moments.push(...moves.map((to, index) => ({
    narration: `Step ${index + 1}.`,
    actions: [{ action: "card_move", card: { section: 1, item: 1 }, to, timing: "during_speech" }],
  })));
  plan.sections[0].student_activities = practice ? [{
    kind: "card_practice", card: { section: 1, item: 1 }, first: practice[0], second: practice[1],
    prompt: prompt ?? "Your turn: compare the new pair.", hints,
    ...(praise ? { success_message: praise } : {}),
  }] : [];
  if (!practice) delete plan.sections[0].student_activities;
  if (typed) {
    plan.sections[1].student_activities = [{
      kind: "numeric_answer", prompt: typed.prompt, answer: typed.answer, check: typed.answer,
      reference: reusable(1, 1), hints: ["Look at the chart."],
    }];
  }
  return plan;
}

/**
 * A times-ten lesson (OLL decision 0028) as a model writes it (owner, 2026-11-28: explicit inputs): the question
 * (`{ kind, amount, unit, asked_unit }`: 3 tenths = ? thousandths is { count, 3, "tenths", "thousandths" }; 700 and 70
 * is { times, 7, "hundreds", "tens" }), the demonstration as targets on the card in moments of their own (`moves`: to
 * the unit asked by default), and the practice, when there is one, as an amount and its unit on the card. `typed` adds
 * a model's typed question in section 2, placed by the card.
 */
export function timesTenPlan({ question, practice, moves = ["unit_asked"], prompt, hints = ["Count the target column."], praise, typed }) {
  const plan = samplePlan("place_value_times_ten");
  const first = plan.sections[0].moments[0];
  first.actions = first.actions.filter((action) => action.action !== "card_move");
  first.actions[0].content = { capability: "place_value_times_ten", parameters: question === undefined ? {} : { times_ten_question: question } };
  plan.sections[0].moments.push(...moves.map((to, index) => ({
    narration: `Step ${index + 1}.`,
    actions: [{ action: "card_move", card: { section: 1, item: 1 }, to, timing: "during_speech" }],
  })));
  plan.sections[0].student_activities = practice ? [{
    kind: "card_practice", card: { section: 1, item: 1 }, amount: practice.amount, unit: practice.unit,
    prompt: prompt ?? "Your turn: count the new amount in the new unit.", hints,
    ...(praise ? { success_message: praise } : {}),
  }] : [];
  if (!practice) delete plan.sections[0].student_activities;
  if (typed) {
    plan.sections[1].student_activities = [{
      kind: "numeric_answer", prompt: typed.prompt, answer: typed.answer, check: typed.answer,
      reference: reusable(1, 1), hints: ["Count the target column."],
    }];
  }
  return plan;
}

/** The columns a pair needs on the trade card: from its lower decimal place up to the highest place of a, b or the answer. */
export function placeValueTradeColumnCount(operation, [a, b]) {
  const thousandths = (value) => Math.round(value * 1000);
  const decimals = (value) => (thousandths(value) % 1000 === 0 ? 0 : thousandths(value) % 100 === 0 ? 1 : 2);
  const top = (value) => (value >= 1 ? String(Math.floor(value)).length - 1 : value >= 0.1 ? -1 : value >= 0.01 ? -2 : -3);
  const low = -Math.max(decimals(a), decimals(b));
  return Math.max(top(a), top(b), top(operation === "add" ? a + b : a - b), low) - low + 1;
}

/**
 * The fixtures behind the request-hash check: the complete course fixtures
 * plus one model-compatible sample per registered recipe, so every recipe's
 * rules and section facts appear in some request.
 */
export function requestHashFixtures(registry, courseFixtures) {
  const fixtures = { ...courseFixtures };
  for (const capability of Object.keys(registry)) {
    // A route B component has no legacy sample (Phase 2A: both families in one registry).
    if (registry[capability].route_b) continue;
    const plan = makeSamplePlanModelCompatible(samplePlan(capability));
    // Without steps the diagram is removed and the sample has nothing to close on.
    if (capability === "process_diagram") plan.sections[0].moments[0].actions[0].content.parameters = { steps: ["观察", "计算", "验证"] };
    fixtures[`sample_${capability}`] = plan;
  }
  return fixtures;
}
