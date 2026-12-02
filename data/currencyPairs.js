window.currencyPairs = [
    // Principales
    { symbol: "EURUSD", name: "Euro / Dólar estadounidense", pipValue: 10 }, // 0.0001 * 100,000 = 10 USD
    { symbol: "GBPUSD", name: "Libra esterlina / Dólar estadounidense", pipValue: 10 }, // 0.0001 * 100,000 = 10 USD
    { symbol: "USDJPY", name: "Dólar estadounidense / Yen japonés", pipValue: 6.67 }, // 0.01 * 100,000 / 150 ≈ 6.67 USD
    { symbol: "USDCHF", name: "Dólar estadounidense / Franco suizo", pipValue: 11.49 }, // 0.0001 * 100,000 / 0.87 ≈ 11.49 USD
    { symbol: "USDCAD", name: "Dólar estadounidense / Dólar canadiense", pipValue: 7.41 }, // 0.0001 * 100,000 / 1.35 ≈ 7.41 USD
    { symbol: "AUDUSD", name: "Dólar australiano / Dólar estadounidense", pipValue: 10 }, // 0.0001 * 100,000 = 10 USD
    { symbol: "NZDUSD", name: "Dólar neozelandés / Dólar estadounidense", pipValue: 10 }, // 0.0001 * 100,000 = 10 USD
    // Secundarios (crosses)
    { symbol: "EURGBP", name: "Euro / Libra esterlina", pipValue: 12.50 }, // 0.0001 * 100,000 * 1.25 (GBP/USD) ≈ 12.50 USD
    { symbol: "EURJPY", name: "Euro / Yen japonés", pipValue: 7.14 }, // 0.01 * 100,000 / 140 (EUR/JPY ≈ 1.05 * 150) ≈ 7.14 USD
    { symbol: "EURCHF", name: "Euro / Franco suizo", pipValue: 12.05 }, // 0.0001 * 100,000 * 1.05 / 0.87 ≈ 12.05 USD
    { symbol: "GBPJPY", name: "Libra esterlina / Yen japonés", pipValue: 8.33 }, // 0.01 * 100,000 / 120 (GBP/JPY ≈ 1.25 * 150) ≈ 8.33 USD
    { symbol: "GBPCHF", name: "Libra esterlina / Franco suizo", pipValue: 14.37 }, // 0.0001 * 100,000 * 1.25 / 0.87 ≈ 14.37 USD
    { symbol: "AUDJPY", name: "Dólar australiano / Yen japonés", pipValue: 6.67 }, // 0.01 * 100,000 / 150 ≈ 6.67 USD
    { symbol: "AUDNZD", name: "Dólar australiano / Dólar neozelandés", pipValue: 10 }, // 0.0001 * 100,000 * 1 (NZD/USD ≈ 1) ≈ 10 USD
    { symbol: "AUDCAD", name: "Dólar australiano / Dólar canadiense", pipValue: 7.41 }, // 0.0001 * 100,000 / 1.35 ≈ 7.41 USD
    { symbol: "CADJPY", name: "Dólar canadiense / Yen japonés", pipValue: 9.01 }, // 0.01 * 100,000 / (150 / 1.35) ≈ 9.01 USD
    { symbol: "CHFJPY", name: "Franco suizo / Yen japonés", pipValue: 7.69 }, // 0.01 * 100,000 / (150 / 0.87) ≈ 7.69 USD
    // Exóticos
    { symbol: "USDTRY", name: "Dólar estadounidense / Lira turca", pipValue: 0.29 }, // 0.0001 * 100,000 / 34 ≈ 0.29 USD
    { symbol: "USDZAR", name: "Dólar estadounidense / Rand sudafricano", pipValue: 0.59 }, // 0.0001 * 100,000 / 17 ≈ 0.59 USD
    { symbol: "USDMXN", name: "Dólar estadounidense / Peso mexicano", pipValue: 0.50 }, // 0.0001 * 100,000 / 20 ≈ 0.50 USD
    { symbol: "USDPLN", name: "Dólar estadounidense / Zloty polaco", pipValue: 2.56 }, // 0.0001 * 100,000 / 3.9 ≈ 2.56 USD
    { symbol: "USDSEK", name: "Dólar estadounidense / Corona sueca", pipValue: 0.98 }, // 0.0001 * 100,000 / 10.2 ≈ 0.98 USD
    { symbol: "USDNOK", name: "Dólar estadounidense / Corona noruega", pipValue: 0.95 }, // 0.0001 * 100,000 / 10.5 ≈ 0.95 USD
    { symbol: "USDHKD", name: "Dólar estadounidense / Dólar de Hong Kong", pipValue: 1.28 }, // 0.0001 * 100,000 / 7.8 ≈ 1.28 USD
    { symbol: "USDSGD", name: "Dólar estadounidense / Dólar de Singapur", pipValue: 7.69 }, // 0.0001 * 100,000 / 1.3 ≈ 7.69 USD
    { symbol: "USDHUF", name: "Dólar estadounidense / Florín húngaro", pipValue: 0.29 }, // 0.0001 * 100,000 / 350 ≈ 0.29 USD
    { symbol: "EURTRY", name: "Euro / Lira turca", pipValue: 0.31 }, // 0.0001 * 100,000 * 1.05 / 34 ≈ 0.31 USD
    { symbol: "EURZAR", name: "Euro / Rand sudafricano", pipValue: 0.62 }, // 0.0001 * 100,000 * 1.05 / 17 ≈ 0.62 USD
    { symbol: "EURMXN", name: "Euro / Peso mexicano", pipValue: 0.53 }, // 0.0001 * 100,000 * 1.05 / 20 ≈ 0.53 USD
    { symbol: "EURPLN", name: "Euro / Zloty polaco", pipValue: 2.69 }, // 0.0001 * 100,000 * 1.05 / 3.9 ≈ 2.69 USD
    { symbol: "EURSEK", name: "Euro / Corona sueca", pipValue: 1.03 }, // 0.0001 * 100,000 * 1.05 / 10.2 ≈ 1.03 USD
    { symbol: "EURNOK", name: "Euro / Corona noruega", pipValue: 1.00 }, // 0.0001 * 100,000 * 1.05 / 10.5 ≈ 1.00 USD
    { symbol: "EURHUF", name: "Euro / Florín húngaro", pipValue: 0.30 } // 0.0001 * 100,000 * 1.05 / 350 ≈ 0.30 USD
];