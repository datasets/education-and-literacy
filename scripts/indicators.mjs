// The UIS indicators this dataset keeps, with DataHub's grouping columns.
// topic: literacy | out_of_school | completion | enrolment | expenditure
// level: ISCED level the indicator refers to (or the age group for literacy).
const sexes = [["", "both"], [".F", "female"], [".M", "male"]];
const rows = [];
for (const [age, level] of [["15T99", "adult_15plus"], ["15T24", "youth_15_24"]])
  for (const [s, sex] of sexes) rows.push({ code: `LR.AG${age}${s}`, topic: "literacy", level, sex, unit: "percent" });
for (const [l, level] of [["1", "primary"], ["2", "lower_secondary"], ["3", "upper_secondary"], ["1T3", "primary_and_secondary"]])
  for (const [s, sex] of sexes) rows.push({ code: `ROFST.${l}${s}.CP`, topic: "out_of_school", level, sex, unit: "percent" });
for (const [l, level] of [["1", "primary"], ["2", "lower_secondary"], ["3", "upper_secondary"]])
  for (const [s, sex] of sexes) rows.push({ code: `OFST.${l}${s}.CP`, topic: "out_of_school", level, sex, unit: "number" });
for (const [l, level] of [["1", "primary"], ["2", "lower_secondary"], ["3", "upper_secondary"]])
  for (const [s, sex] of sexes) rows.push({ code: `CR.${l}${s}`, topic: "completion", level, sex, unit: "percent" });
for (const [l, level] of [["1", "primary"], ["2", "lower_secondary"], ["3", "upper_secondary"], ["5T8", "tertiary"]])
  for (const [s, sex] of sexes) rows.push({ code: `GER.${l}${s}`, topic: "enrolment", level, sex, unit: "percent" });
rows.push({ code: "XGDP.FSGOV", topic: "expenditure", level: "all_levels", sex: "both", unit: "percent_of_gdp" });
export const INDICATORS = rows;
